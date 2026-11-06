#!/usr/bin/env bash
# Proves the V1 HTTP contract against a running API:
# create, SSE after create and execute, same container_id, artifact download, stop -> 409.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-43110}"
BASE="http://127.0.0.1:${PORT}"
API="$BASE/api/v1"
SERVER_PID=""
DATA_DIR=""

cleanup() {
  if [[ -n "${SERVER_PID}" ]]; then
    kill "${SERVER_PID}" >/dev/null 2>&1 || true
    wait "${SERVER_PID}" >/dev/null 2>&1 || true
  fi
  if [[ -n "${DATA_DIR}" && -d "${DATA_DIR}" ]]; then
    rm -rf "${DATA_DIR}"
  fi
}
trap cleanup EXIT

pick() {
  node --input-type=module -e '
    const expr = process.argv[1];
    let raw = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { raw += chunk; });
    process.stdin.on("end", () => {
      const j = JSON.parse(raw);
      const value = Function("j", "return (" + expr + ")")(j);
      if (value === undefined || value === null) {
        console.error("missing " + expr);
        process.exit(2);
      }
      process.stdout.write(typeof value === "string" ? value : JSON.stringify(value));
    });
  ' "$1"
}

echo "smoke: API ${API}"
if ! curl -sf "${BASE}/health" >/dev/null 2>&1; then
  DATA_DIR="$(mktemp -d "${TMPDIR:-/tmp}/vtask-e2e.XXXXXX")"
  echo "smoke: starting api on :${PORT}"
  (
    cd "${ROOT}"
    AGENT_FAST=1 PORT="${PORT}" DATA_DIR="${DATA_DIR}" pnpm --filter @vtask/api start
  ) >/tmp/vtask-e2e-api.log 2>&1 &
  SERVER_PID=$!
  ready=0
  for _ in $(seq 1 50); do
    if curl -sf "${BASE}/health" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 0.2
  done
  if [[ "${ready}" != "1" ]]; then
    echo "smoke: api did not become healthy" >&2
    cat /tmp/vtask-e2e-api.log >&2 || true
    exit 1
  fi
else
  echo "smoke: reusing api already listening on :${PORT}"
fi

CREATE_BODY="$(mktemp)"
curl -sf -o "${CREATE_BODY}" -w "" \
  -X POST "${API}/tasks" \
  -H "content-type: application/json" \
  -d '{"description":"Device fails to install OTA package on reboot.\n[OTA] Verification failed: signature mismatch","skill":"ota-scene-reconstruct","model":"qwen3-72b-instruct","timeout_minutes":30}'
TASK_ID="$(pick 'j.task_id' < "${CREATE_BODY}")"
CONTAINER_ID="$(pick 'j.container_id' < "${CREATE_BODY}")"
CREATED_STATUS="$(pick 'j.status' < "${CREATE_BODY}")"
echo "smoke: created task ${TASK_ID} container ${CONTAINER_ID} status ${CREATED_STATUS}"
[[ "${CREATED_STATUS}" == "created" ]]
[[ "${CONTAINER_ID}" == cnt_* ]]

DETAIL="$(curl -sf "${API}/tasks/${TASK_ID}")"
PID_BEFORE="$(pick 'j.container_pid' <<<"${DETAIL}")"
[[ "$(pick 'j.container_id' <<<"${DETAIL}")" == "${CONTAINER_ID}" ]]
[[ "$(pick 'j.container_status' <<<"${DETAIL}")" == "running" ]]

SSE="$(mktemp)"
curl -sN --max-time 25 "${API}/tasks/${TASK_ID}/logs/stream" > "${SSE}" &
SSE_PID=$!

wait_for_file() {
  local needle="$1"
  local file="$2"
  for _ in $(seq 1 80); do
    if grep -q "${needle}" "${file}"; then
      return 0
    fi
    sleep 0.25
  done
  echo "smoke: timed out waiting for [${needle}]" >&2
  echo "----- sse -----" >&2
  cat "${file}" >&2 || true
  return 1
}

wait_idle() {
  local id="$1"
  for _ in $(seq 1 80); do
    local detail
    detail="$(curl -sf "${API}/tasks/${id}")" || true
    if [[ -n "${detail}" && "$(printf '%s' "${detail}" | pick 'j.busy')" == "false" ]]; then
      return 0
    fi
    sleep 0.25
  done
  echo "smoke: task ${id} stayed busy" >&2
  return 1
}

wait_for_file "Model config injected once" "${SSE}"
echo "smoke: sse has creation output"
wait_idle "${TASK_ID}"

EXEC_BODY="$(mktemp)"
curl -sf -o "${EXEC_BODY}" \
  -X POST "${API}/tasks/${TASK_ID}/execute" \
  -H "content-type: application/json" \
  -d '{"prompt":"Continue on the same container and confirm the model config was not injected again.","stream":true}'
EXEC_CONTAINER="$(pick 'j.container_id' < "${EXEC_BODY}")"
EXEC_ACCEPTED="$(pick 'j.accepted' < "${EXEC_BODY}")"
echo "smoke: execute container ${EXEC_CONTAINER} accepted ${EXEC_ACCEPTED}"
[[ "${EXEC_ACCEPTED}" == "true" ]]
[[ "${EXEC_CONTAINER}" == "${CONTAINER_ID}" ]]

wait_for_file "same container" "${SSE}"
echo "smoke: sse has execute output on the same container"
kill "${SSE_PID}" >/dev/null 2>&1 || true
wait "${SSE_PID}" >/dev/null 2>&1 || true

RESULT=""
RESULT_COUNT=""
for _ in $(seq 1 80); do
  if RESULT="$(curl -sf "${API}/tasks/${TASK_ID}/artifacts/result.json" 2>/dev/null)"; then
    RESULT_COUNT="$(printf '%s' "${RESULT}" | pick 'j.execution_count' || true)"
    if [[ "${RESULT_COUNT}" == "2" ]]; then
      break
    fi
  fi
  sleep 0.25
done
RESULT_CONTAINER="$(printf '%s' "${RESULT}" | pick 'j.container_id')"
RESULT_INJECTIONS="$(pick 'j.model_injections' <<<"${RESULT}")"
echo "smoke: result.json container ${RESULT_CONTAINER} executions ${RESULT_COUNT} injections ${RESULT_INJECTIONS}"
[[ "${RESULT_CONTAINER}" == "${CONTAINER_ID}" ]]
[[ "${RESULT_COUNT}" == "2" ]]
[[ "${RESULT_INJECTIONS}" == "1" ]]

DETAIL_AFTER="$(curl -sf "${API}/tasks/${TASK_ID}")"
PID_AFTER="$(pick 'j.container_pid' <<<"${DETAIL_AFTER}")"
echo "smoke: pid before ${PID_BEFORE} after ${PID_AFTER}"
[[ -n "${PID_BEFORE}" && "${PID_BEFORE}" != "null" ]]
[[ "${PID_BEFORE}" == "${PID_AFTER}" ]]

STOP="$(curl -sf -X POST "${API}/tasks/${TASK_ID}/stop" -H "content-type: application/json" -d '{"reason":"smoke"}')"
[[ "$(pick 'j.status' <<<"${STOP}")" == "stopped" ]]

CONFLICT_CODE="$(curl -s -o /tmp/vtask-e2e-conflict.json -w "%{http_code}" \
  -X POST "${API}/tasks/${TASK_ID}/execute" \
  -H "content-type: application/json" \
  -d '{"prompt":"should be rejected"}')"
echo "smoke: execute after stop -> ${CONFLICT_CODE}"
[[ "${CONFLICT_CODE}" == "409" ]]

LOG_FILE="$(mktemp)"
node --input-type=module -e '
  const fs = await import("node:fs");
  const head = "FIRST_LINE_SENTINEL\n";
  const tail = "TAIL_SENTINEL_NOT_IN_PROMPT\n";
  const body = head + "pad-line\n".repeat(2000) + tail;
  if (Buffer.byteLength(body) <= 10000) process.exit(2);
  fs.writeFileSync(process.argv[1], body);
' "${LOG_FILE}"
LOG_BYTES="$(wc -c < "${LOG_FILE}" | tr -d " ")"

IMPORT_CREATE="$(mktemp)"
curl -sf -o "${IMPORT_CREATE}" \
  -X POST "${API}/tasks" \
  -H "content-type: application/json" \
  -d '{"description":"Short bug summary for a large attached log","skill":"verify-log-triage","model":"qwen3-32b-instruct"}'
IMPORT_TASK="$(pick 'j.task_id' < "${IMPORT_CREATE}")"
IMPORT_CONTAINER="$(pick 'j.container_id' < "${IMPORT_CREATE}")"
echo "smoke: import task ${IMPORT_TASK} container ${IMPORT_CONTAINER}"

IMPORT_BODY="$(mktemp)"
curl -sf -o "${IMPORT_BODY}" \
  -X POST "${API}/tasks/${IMPORT_TASK}/imports" \
  -F "log=@${LOG_FILE};filename=bug.log"
IMPORT_PATH="$(pick 'j.path' < "${IMPORT_BODY}")"
IMPORT_SIZE="$(pick 'j.size' < "${IMPORT_BODY}")"
echo "smoke: stored ${IMPORT_PATH} bytes ${IMPORT_SIZE}"
[[ "${IMPORT_SIZE}" == "${LOG_BYTES}" ]]
[[ "${IMPORT_SIZE}" -gt 10000 ]]
[[ -f "${IMPORT_PATH}" ]]
case "${IMPORT_PATH}" in
  *"/imports/bug.log") ;;
  *) echo "smoke: import path is not under imports/" >&2; exit 1 ;;
esac

wait_idle "${IMPORT_TASK}"
IMPORT_SSE="$(mktemp)"
curl -sN --max-time 25 "${API}/tasks/${IMPORT_TASK}/logs/stream" > "${IMPORT_SSE}" &
IMPORT_SSE_PID=$!
IMPORT_EXEC="$(mktemp)"
curl -sf -o "${IMPORT_EXEC}" \
  -X POST "${API}/tasks/${IMPORT_TASK}/execute" \
  -H "content-type: application/json" \
  -d '{"prompt":"Inspect the attached log by path only.","import_filename":"bug.log"}'
[[ "$(pick 'j.container_id' < "${IMPORT_EXEC}")" == "${IMPORT_CONTAINER}" ]]
[[ "$(pick 'j.accepted' < "${IMPORT_EXEC}")" == "true" ]]
wait_for_file "Import streamed" "${IMPORT_SSE}"
wait_for_file "bytes=${IMPORT_SIZE}" "${IMPORT_SSE}"
if grep -q "TAIL_SENTINEL_NOT_IN_PROMPT" "${IMPORT_SSE}"; then
  echo "smoke: SSE contained the log body" >&2
  exit 1
fi
kill "${IMPORT_SSE_PID}" >/dev/null 2>&1 || true
wait "${IMPORT_SSE_PID}" >/dev/null 2>&1 || true

SESSION_OK=0
for _ in $(seq 1 40); do
  if curl -sf "${API}/tasks/${IMPORT_TASK}/artifacts/session-state.json" | grep -q "IMPORT path=${IMPORT_PATH}"; then
    SESSION_OK=1
    break
  fi
  sleep 0.25
done
[[ "${SESSION_OK}" == "1" ]]
SESSION_JSON="$(curl -sf "${API}/tasks/${IMPORT_TASK}/artifacts/session-state.json")"
if printf '%s' "${SESSION_JSON}" | grep -q "TAIL_SENTINEL_NOT_IN_PROMPT"; then
  echo "smoke: ACP session prompt contained the log body" >&2
  exit 1
fi
if printf '%s' "${SESSION_JSON}" | grep -q "FIRST_LINE_SENTINEL"; then
  echo "smoke: ACP session prompt contained a log line" >&2
  exit 1
fi
REPORT="$(curl -sf "${API}/tasks/${IMPORT_TASK}/artifacts/report.md")"
printf '%s' "${REPORT}" | grep -q "FIRST_LINE_SENTINEL"
printf '%s' "${REPORT}" | grep -q "bytes: ${IMPORT_SIZE}"

BAD_NAME="$(curl -s -o /tmp/vtask-e2e-bad-import.json -w "%{http_code}" \
  -X POST "${API}/tasks/${IMPORT_TASK}/imports" \
  -F "log=@${LOG_FILE};filename=../passwd.log")"
echo "smoke: traversal filename -> ${BAD_NAME}"
[[ "${BAD_NAME}" == "400" ]]

BINARY_FILE="$(mktemp)"
printf 'visible\x00binary\n' > "${BINARY_FILE}"
BINARY_CODE="$(curl -s -o /tmp/vtask-e2e-binary.json -w "%{http_code}" \
  -X POST "${API}/tasks/${IMPORT_TASK}/imports" \
  -F "log=@${BINARY_FILE};filename=bad.log")"
echo "smoke: binary content -> ${BINARY_CODE}"
[[ "${BINARY_CODE}" == "400" ]]
rm -f "${BINARY_FILE}"

BAD_REF="$(curl -s -o /tmp/vtask-e2e-bad-ref.json -w "%{http_code}" \
  -X POST "${API}/tasks/${IMPORT_TASK}/execute" \
  -H "content-type: application/json" \
  -d '{"prompt":"no","import_filename":"../../etc/passwd"}')"
echo "smoke: outside import_filename -> ${BAD_REF}"
[[ "${BAD_REF}" == "400" ]]

curl -sf -X POST "${API}/tasks/${IMPORT_TASK}/stop" -H "content-type: application/json" -d '{"reason":"import smoke"}' >/dev/null
rm -f "${LOG_FILE}"
echo "smoke: large-log ingest PASS"

echo "smoke: retain 3 and delete"
RETAIN_IDS=()
for slot in 1 2 3 4; do
  SLOT_BODY="$(mktemp)"
  curl -sf -o "${SLOT_BODY}" \
    -X POST "${API}/tasks" \
    -H "content-type: application/json" \
    -d "{\"description\":\"retain slot ${slot}\",\"skill\":\"ota-scene-reconstruct\",\"model\":\"qwen3-32b-instruct\"}"
  RETAIN_IDS+=("$(pick 'j.task_id' < "${SLOT_BODY}")")
  rm -f "${SLOT_BODY}"
done
RETAIN_LIST="$(curl -sf "${API}/tasks?page_size=100&sort=created_at")"
RETAIN_TOTAL="$(printf '%s' "${RETAIN_LIST}" | pick 'j.total')"
echo "smoke: after 4 creates, list total ${RETAIN_TOTAL}"
[[ "${RETAIN_TOTAL}" == "3" ]]
printf '%s' "${RETAIN_LIST}" | grep -q "${RETAIN_IDS[1]}"
printf '%s' "${RETAIN_LIST}" | grep -q "${RETAIN_IDS[2]}"
printf '%s' "${RETAIN_LIST}" | grep -q "${RETAIN_IDS[3]}"
if printf '%s' "${RETAIN_LIST}" | grep -q "${RETAIN_IDS[0]}"; then
  echo "smoke: oldest task ${RETAIN_IDS[0]} was still listed" >&2
  exit 1
fi
if [[ -n "${DATA_DIR}" ]]; then
  if [[ -e "${DATA_DIR}/${RETAIN_IDS[0]}" ]]; then
    echo "smoke: oldest workdir was not purged" >&2
    exit 1
  fi
  mkdir -p "${DATA_DIR}/${RETAIN_IDS[3]}/imports"
  echo "report body" > "${DATA_DIR}/${RETAIN_IDS[3]}/report.md"
  echo "import body" > "${DATA_DIR}/${RETAIN_IDS[3]}/imports/bug.log"
fi
DELETE_BODY="$(curl -sf -X DELETE "${API}/tasks/${RETAIN_IDS[3]}")"
[[ "$(printf '%s' "${DELETE_BODY}" | pick 'j.deleted')" == "true" ]]
[[ "$(printf '%s' "${DELETE_BODY}" | pick 'j.task_id')" == "${RETAIN_IDS[3]}" ]]
AFTER_DELETE="$(curl -sf "${API}/tasks?page_size=100&sort=created_at")"
[[ "$(printf '%s' "${AFTER_DELETE}" | pick 'j.total')" == "2" ]]
if printf '%s' "${AFTER_DELETE}" | grep -q "${RETAIN_IDS[3]}"; then
  echo "smoke: deleted task still listed" >&2
  exit 1
fi
DELETE_STATUS="$(curl -s -o /dev/null -w "%{http_code}" "${API}/tasks/${RETAIN_IDS[3]}")"
echo "smoke: get after delete -> ${DELETE_STATUS}"
[[ "${DELETE_STATUS}" == "404" ]]
if [[ -n "${DATA_DIR}" ]]; then
  if [[ -e "${DATA_DIR}/${RETAIN_IDS[3]}" ]]; then
    echo "smoke: deleted workdir still present" >&2
    exit 1
  fi
  [[ -f "${DATA_DIR}/${RETAIN_IDS[1]}/config.toml" ]]
fi
echo "smoke: retain-3 and delete PASS"

echo "smoke: PASS"
