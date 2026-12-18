import { BriefcaseBusiness, ChevronRight, TrendingUp, type LucideIcon } from "lucide-react";

export function PanelHeader({
  title,
  subtitle,
  action,
  onAction,
}: {
  title: string;
  subtitle: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="panel-header">
      <div>
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </div>
      {action && onAction && (
        <button type="button" onClick={onAction}>
          {action}
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <BriefcaseBusiness size={25} />
      <span>{text}</span>
    </div>
  );
}

export function Metric({
  icon: Icon,
  label,
  value,
  note,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  note: string;
  tone: "violet" | "blue" | "green" | "amber";
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}>
        <Icon size={20} />
      </div>
      <p>{label}</p>
      <div className="metric-value">
        <strong>{value}</strong>
        <span className={tone === "amber" ? "warning" : "positive"}>
          {tone !== "amber" && <TrendingUp size={13} />} {note}
        </span>
      </div>
    </article>
  );
}
