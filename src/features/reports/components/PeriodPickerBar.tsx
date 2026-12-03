import { Button, Input, Label } from "@/components/ui";
import { GLOBAL_REPORT_PERIODS } from "../libs/reportFormat";

export function PeriodPickerBar({
  period,
  onChange,
  since,
  until,
  onSinceChange,
  onUntilChange,
}: {
  period: string;
  onChange: (next: string) => void;
  since: string;
  until: string;
  onSinceChange: (val: string) => void;
  onUntilChange: (val: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {GLOBAL_REPORT_PERIODS.map(([key, label]) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={period === key ? "solid" : "outline"}
            onClick={() => onChange(key)}
          >
            {label}
          </Button>
        ))}
      </div>
      {period === "custom" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor="rep-period-since">Desde</Label>
            <Input
              id="rep-period-since"
              type="datetime-local"
              value={since}
              onChange={(e) => onSinceChange(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="rep-period-until">Hasta</Label>
            <Input
              id="rep-period-until"
              type="datetime-local"
              value={until}
              onChange={(e) => onUntilChange(e.target.value)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
