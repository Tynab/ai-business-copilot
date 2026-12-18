import { customerStatusLabel, money, taskStatusLabel } from "@/lib/format";
import type { OperationsReport } from "@/lib/types";

import { Empty, PanelHeader } from "./ui";

const label = (labels: Record<string, string>, key: string) => labels[key] ?? key;

export function Reports({ report }: { report?: OperationsReport }) {
  if (!report) {
    return (
      <section className="panel page-panel">
        <Empty text="Chưa có dữ liệu báo cáo" />
      </section>
    );
  }
  const maxPortfolio = Math.max(...report.owner_performance.map((item) => item.portfolio_value), 1);

  return (
    <div className="reports-grid">
      <section className="panel report-card">
        <PanelHeader title="Sức khỏe khách hàng" subtitle="Phân bổ theo trạng thái" />
        <div className="distribution">
          {Object.entries(report.customer_distribution).map(([key, value]) => (
            <div key={key}>
              <div className={`donut-value ${key}`}>{value}</div>
              <span>{label(customerStatusLabel, key)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="panel report-card">
        <PanelHeader title="Tiến độ công việc" subtitle="Phân bổ theo trạng thái" />
        <div className="distribution">
          {Object.entries(report.task_distribution).map(([key, value]) => (
            <div key={key}>
              <div className={`donut-value ${key}`}>{value}</div>
              <span>{label(taskStatusLabel, key)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="panel owner-report">
        <PanelHeader title="Danh mục theo nhân viên" subtitle="Giá trị khách hàng đang phụ trách" />
        {report.owner_performance.length ? (
          report.owner_performance.map((item) => (
            <div className="owner-row" key={item.owner}>
              <div>
                <strong>{item.owner}</strong>
                <span>{item.customers} khách hàng</span>
              </div>
              <div className="owner-bar">
                <i style={{ width: `${(item.portfolio_value / maxPortfolio) * 100}%` }} />
              </div>
              <strong>{money(item.portfolio_value)}</strong>
            </div>
          ))
        ) : (
          <Empty text="Chưa có khách hàng nào được phân công" />
        )}
      </section>
    </div>
  );
}
