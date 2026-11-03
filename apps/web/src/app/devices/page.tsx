import { Box } from "lucide-react";

export default function DevicesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Devices</h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        V1 does not attach a device broker. The skill you pick runs inside the task container and writes artifacts
        into that container&apos;s workdir. Wiring a real target device is outside this version.
      </p>
      <div className="mt-6 rounded-xl border border-dashed border-line bg-card px-6 py-12 text-center">
        <Box className="mx-auto h-8 w-8 text-faint" />
        <div className="mt-3 text-sm font-medium">No devices registered</div>
        <p className="mt-1 text-xs text-faint">Create a task to run a skill against the description and logs you paste.</p>
      </div>
    </div>
  );
}
