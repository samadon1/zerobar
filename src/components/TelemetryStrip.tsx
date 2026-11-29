import React from 'react';
import { Cpu, ShieldCheck, ArrowUpRight } from 'lucide-react';
import type { TelemetryRecord, TriageBeacon } from '../types/mesh';
import type { DeviceCapabilityStatus } from '../services/hybridEngine';

interface TelemetryStripProps {
  capabilities: DeviceCapabilityStatus | null;
  telemetry: TelemetryRecord[];
  beacons: TriageBeacon[];
}

/**
 * 5x7 LED dot-matrix bar chart.
 */
const DotMatrixBars: React.FC<{
  columns: number[];
  activeColor: string;
  glowColor: string;
}> = ({ columns, activeColor, glowColor }) => {
  const rows = 5;
  const cols = 7;

  return (
    <svg
      width="50"
      height="34"
      viewBox="0 0 50 34"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {Array.from({ length: cols }).map((_, colIdx) => {
        const activeHeight = Math.max(0, Math.min(rows, columns[colIdx] ?? 0));
        const cx = 3.5 + colIdx * 7.15;
        return Array.from({ length: rows }).map((__, rowFromBottom) => {
          const cy = 30.5 - rowFromBottom * 6.75;
          const isLit = rowFromBottom < activeHeight;
          const isTopDot = rowFromBottom === activeHeight - 1;
          return (
            <circle
              key={`${colIdx}-${rowFromBottom}`}
              cx={cx}
              cy={cy}
              r={1.95}
              fill={isLit ? activeColor : 'rgba(255,255,255,0.08)'}
              fillOpacity={isLit ? (isTopDot ? 1 : 0.78) : 1}
              style={
                isLit && isTopDot
                  ? { filter: `drop-shadow(0 0 3.5px ${glowColor})` }
                  : undefined
              }
            />
          );
        });
      })}
    </svg>
  );
};

export const TelemetryStrip: React.FC<TelemetryStripProps> = ({
  capabilities,
  telemetry,
  beacons,
}) => {
  const edgeCount = telemetry.filter(
    (t) =>
      t.modeConfigured === 'ONLY_ON_DEVICE' ||
      t.modeConfigured === 'PREFER_ON_DEVICE'
  ).length;

  const totalCount = telemetry.length;

  const totalPiiBlocked = beacons.reduce(
    (sum, b) => sum + b.piiRedactedTypes.length,
    0
  );

  const avgBeaconBytes =
    beacons.length > 0
      ? Math.round(
          beacons.reduce((sum, b) => sum + b.beaconBytes, 0) / beacons.length
        )
      : 0;

  // Share of calls a model actually answered, as opposed to the local rules.
  const modelCount = telemetry.filter(
    (t) => t.inferenceSource !== 'LOCAL_RULES'
  ).length;
  const modelPct =
    totalCount > 0 ? Math.round((modelCount / totalCount) * 100) : 0;

  const edgeLabel =
    capabilities?.chromeBuiltInAI === 'AVAILABLE'
      ? 'Chrome Gemini Nano'
      : capabilities?.firebaseConnected
      ? 'Cloud Gemini with local rules'
      : 'Local rules';

  // Both dot charts are drawn from session data: the latency of the last seven
  // calls (log scale, 1 to 5 dots) and the identifiers removed from the last
  // seven beacons.
  const padLeft = (values: number[]) =>
    [...Array(Math.max(0, 7 - values.length)).fill(0), ...values].slice(-7);
  const limeColumns = padLeft(
    telemetry
      .slice(0, 7)
      .reverse()
      .map((t) =>
        Math.min(5, Math.max(1, Math.round(Math.log10(Math.max(1, t.latencyMs)) + 0.5)))
      )
  );
  const amberColumns = padLeft(
    beacons
      .slice(0, 7)
      .reverse()
      .map((b) => Math.min(5, b.piiRedactedTypes.length))
  );

  return (
    <div
      role="region"
      aria-label="Hybrid Inference Telemetry"
      className="grid grid-cols-2 gap-2.5 shrink-0"
    >
      {/* Hybrid AI: on-device calls out of all calls this session */}
      <div className="bg-white/[0.03] border border-white/[0.05] rounded-2xl p-2.5 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A919E] font-normal whitespace-nowrap">
            <Cpu className="w-3.5 h-3.5 text-[#8A919E] shrink-0" strokeWidth={1.75} />
            <span>Hybrid AI</span>
          </span>
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              capabilities?.chromeBuiltInAI === 'AVAILABLE'
                ? 'bg-[#B7E852]'
                : 'bg-[#B7E852]/75'
            }`}
            title={`Edge Runtime: ${edgeLabel}`}
          />
        </div>

        <div className="flex items-end justify-between gap-1.5">
          <div className="min-w-0">
            <div className="flex items-baseline tracking-tight tabular-nums leading-none">
              <span className="text-[24px] font-medium text-[#F3F4F6]">
                {edgeCount}
              </span>
              <span className="text-[18px] font-normal text-[#6B7280]">
                /{totalCount}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[10.5px] whitespace-nowrap">
              <span className="inline-flex items-center text-[#B7E852] font-medium">
                <ArrowUpRight className="w-3 h-3 shrink-0" />
                {modelPct}%
              </span>
              <span className="text-[#6B7280]">by model</span>
            </div>
          </div>

          <DotMatrixBars
            columns={limeColumns}
            activeColor="#B7E852"
            glowColor="rgba(183,232,82,0.55)"
          />
        </div>
      </div>

      {/* Privacy Vault: identifiers removed on-device this session */}
      <div className="bg-white/[0.03] border border-white/[0.05] rounded-2xl p-2.5 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A919E] font-normal whitespace-nowrap">
            <ShieldCheck
              className="w-3.5 h-3.5 text-[#8A919E] shrink-0"
              strokeWidth={1.75}
            />
            <span>Privacy Vault</span>
          </span>
          <span className="text-[10px] text-[#6B7280] tabular-nums whitespace-nowrap shrink-0">
            {beacons.length} {beacons.length === 1 ? 'beacon' : 'beacons'}
          </span>
        </div>

        <div className="flex items-end justify-between gap-1.5">
          <div className="min-w-0">
            <div
              className="text-[24px] font-medium tracking-tight text-[#F3F4F6] tabular-nums leading-none"
              title="Identifiers removed on-device across the beacons in this session"
            >
              {totalPiiBlocked}
              <span className="text-[12px] font-normal text-[#6B7280]"> removed</span>
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[10.5px] whitespace-nowrap tabular-nums">
              <span className="text-[#F2B84B] font-medium">
                {avgBeaconBytes}B
              </span>
              <span className="text-[#6B7280]">avg</span>
            </div>
          </div>

          <DotMatrixBars
            columns={amberColumns}
            activeColor="#F2B84B"
            glowColor="rgba(242,184,75,0.55)"
          />
        </div>
      </div>
    </div>
  );
};

export const InferenceBadge: React.FC<{
  mode: TelemetryRecord['modeConfigured'];
  source: TelemetryRecord['inferenceSource'];
  latencyMs?: number;
}> = ({ mode, source, latencyMs }) => {
  // The badge reports where the tokens actually ran (response.inferenceSource),
  // not just the mode that was requested.
  void mode;
  const dotClass =
    source === 'IN_CLOUD'
      ? 'bg-[#F2B84B]'
      : source === 'ON_DEVICE'
      ? 'bg-[#B7E852]'
      : 'bg-[#8A919E]';
  const label =
    source === 'IN_CLOUD'
      ? 'Cloud Gemini'
      : source === 'ON_DEVICE'
      ? 'Gemini Nano'
      : 'Local rules';
  const title =
    source === 'IN_CLOUD'
      ? 'inferenceSource: IN_CLOUD'
      : source === 'ON_DEVICE'
      ? 'inferenceSource: ON_DEVICE'
      : 'No model ran: deterministic local fallback';

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[11px] text-[#D1D5DB] tabular-nums whitespace-nowrap"
      title={title}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
      <span>{label}</span>
      {latencyMs !== undefined && (
        <span className="text-[#6B7280]">{latencyMs}ms</span>
      )}
    </span>
  );
};
