---- MODULE TaskLife ----
\* One verification task, as the orchestrator in apps/api actually moves it.
\* Timeout is a small stand-in for timeout_minutes. A quiet tick is time passing
\* while the container only heartbeats: last_activity does not move.

EXTENDS Integers

CONSTANT Timeout

VARIABLES task, container, busy, failure_shown, reaped_while_working, idle, injections

vars == <<task, container, busy, failure_shown, reaped_while_working, idle, injections>>

TaskStates == {"absent", "running", "completed", "failed", "stopped"}
ContainerStates == {"down", "up"}

TypeOK ==
    /\ task \in TaskStates
    /\ container \in ContainerStates
    /\ busy \in BOOLEAN
    /\ failure_shown \in BOOLEAN
    /\ reaped_while_working \in BOOLEAN
    /\ idle \in 0..Timeout
    /\ injections \in 0..1

Init ==
    /\ task = "absent"
    /\ container = "down"
    /\ busy = FALSE
    /\ failure_shown = FALSE
    /\ reaped_while_working = FALSE
    /\ idle = 0
    /\ injections = 0

\* You start the task and the first instruction is accepted.
YouStart ==
    /\ task = "absent"
    /\ task' = "running"
    /\ container' = "up"
    /\ busy' = TRUE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ injections' = 1
    /\ UNCHANGED reaped_while_working

\* The container process never comes up. No container is stored.
ContainerWontStart ==
    /\ task = "absent"
    /\ task' = "failed"
    /\ container' = "down"
    /\ busy' = FALSE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ injections' = 0
    /\ UNCHANGED reaped_while_working

\* The container came up, then the staged log was rejected and the container was destroyed.
ImportRejected ==
    /\ task = "absent"
    /\ task' = "failed"
    /\ container' = "down"
    /\ busy' = FALSE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ injections' = 1
    /\ UNCHANGED reaped_while_working

\* The container is up, then sending the first instruction throws. The task is marked failed
\* and the container is left running.
FirstInstructionFails ==
    /\ task = "absent"
    /\ task' = "failed"
    /\ container' = "up"
    /\ busy' = FALSE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ injections' = 1
    /\ UNCHANGED reaped_while_working

\* The agent reports a successful turn. The container stays up.
TheAgentFinishes ==
    /\ task = "running"
    /\ busy
    /\ container = "up"
    /\ task' = "completed"
    /\ busy' = FALSE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ UNCHANGED <<container, reaped_while_working, injections>>

\* The agent reports that the turn failed. Status stays "running".
TheAgentReportsTheTurnFailed ==
    /\ task = "running"
    /\ busy
    /\ container = "up"
    /\ task' = "running"
    /\ busy' = FALSE
    /\ failure_shown' = TRUE
    /\ idle' = 0
    /\ UNCHANGED <<container, reaped_while_working, injections>>

\* Continue. The code allows this whenever the container is up and the task is not busy,
\* including after a failed turn and after a failed send that left the container up.
YouSendAnother ==
    /\ container = "up"
    /\ ~busy
    /\ task \in {"running", "completed", "failed"}
    /\ task' = "running"
    /\ busy' = TRUE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ UNCHANGED <<container, reaped_while_working, injections>>

\* You end the task. This also applies to a task already marked failed.
YouEndTheTask ==
    /\ task \in {"running", "completed", "failed"}
    /\ task' = "stopped"
    /\ container' = "down"
    /\ busy' = FALSE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ UNCHANGED <<reaped_while_working, injections>>

\* The container process exits on its own.
TheContainerDies ==
    /\ container = "up"
    /\ task \in {"running", "completed", "failed"}
    /\ task' = "failed"
    /\ container' = "down"
    /\ busy' = FALSE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ UNCHANGED <<reaped_while_working, injections>>

\* Time passes with no log, stage, metric, or artifact. A heartbeat does not count.
QuietTick ==
    /\ container = "up"
    /\ idle < Timeout
    /\ idle' = idle + 1
    /\ UNCHANGED <<task, container, busy, failure_shown, reaped_while_working, injections>>

\* The idle sweep. It considers running and completed only, and it does not look at busy.
IdleSweep ==
    /\ container = "up"
    /\ idle >= Timeout
    /\ task \in {"running", "completed"}
    /\ reaped_while_working' = busy
    /\ task' = "stopped"
    /\ container' = "down"
    /\ busy' = FALSE
    /\ failure_shown' = FALSE
    /\ idle' = 0
    /\ UNCHANGED injections

\* A stopped task stays stopped. This keeps the end state from looking like a deadlock.
Done ==
    /\ task = "stopped"
    /\ UNCHANGED vars

Next ==
    \/ YouStart
    \/ ContainerWontStart
    \/ ImportRejected
    \/ FirstInstructionFails
    \/ TheAgentFinishes
    \/ TheAgentReportsTheTurnFailed
    \/ YouSendAnother
    \/ YouEndTheTask
    \/ TheContainerDies
    \/ QuietTick
    \/ IdleSweep
    \/ Done

Spec == Init /\ [][Next]_vars

\* A failed task does not keep a container running.
FailedReleasesContainer == ~(task = "failed" /\ container = "up")

\* When the agent reports the turn failed, the task is marked failed.
ReportedFailureIsFailed == failure_shown => task = "failed"

\* An execution that is still running is not reclaimed for being idle.
NotReapedWhileWorking == ~reaped_while_working

\* Stopped means the container is gone and nothing is running.
StoppedMeansContainerDown == task = "stopped" => container = "down" /\ ~busy

\* A finished turn keeps the same container until you end it or it is reclaimed.
CompletedKeepsContainer == task = "completed" => container = "up" /\ ~busy

\* Work only happens on a live container of a running task.
BusyMeansWorkingContainer == busy => task = "running" /\ container = "up"

\* The model config is injected at most once.
InjectedAtMostOnce == injections <= 1

\* A live container already received that one injection.
LiveContainerWasInjected == container = "up" => injections = 1

====
