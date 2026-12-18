import { ArrowUpRight, Bot, ChevronRight, CircleDollarSign, ListTodo, MessageSquareText, Sparkles, Target, UsersRound } from "lucide-react";

import { customerStatusClass, customerStatusLabel, firstName, formatDate, greeting, money } from "@/lib/format";
import type { BusinessTask, Customer, DashboardMetrics } from "@/lib/types";

import { Empty, Metric, PanelHeader } from "./ui";

export function Overview({
  userName,
  metrics,
  customers,
  tasks,
  goCopilot,
  goCustomers,
  goTasks,
}: {
  userName: string;
  metrics: DashboardMetrics | null;
  customers: Customer[];
  tasks: BusinessTask[];
  goCopilot: () => void;
  goCustomers: () => void;
  goTasks: () => void;
}) {
  const recentCustomers = customers.slice(0, 4);
  const activeTasks = tasks.filter((task) => task.status !== "done").slice(0, 4);
  const show = (value: number | undefined, format: (n: number) => string = String) => (value === undefined ? "—" : format(value));

  return (
    <div className="page-grid">
      <section className="hero-card">
        <div>
          <span className="hero-kicker">
            <Sparkles size={14} /> AI BUSINESS COPILOT
          </span>
          <h2>
            {greeting()}, {firstName(userName)}.
          </h2>
          {metrics ? (
            <p>
              Có <strong>{metrics.at_risk_customers} khách hàng</strong> cần chú ý và <strong>{metrics.overdue_tasks} công việc</strong> quá
              hạn.
            </p>
          ) : (
            <p>Đang tải số liệu vận hành…</p>
          )}
          <button className="primary-button" onClick={goCopilot}>
            <MessageSquareText size={17} /> Hỏi Copilot
          </button>
        </div>
        <div className="orbit-visual">
          <div className="orbit-ring orbit-ring-one" />
          <div className="orbit-ring orbit-ring-two" />
          <div className="core">
            <Bot size={30} />
          </div>
        </div>
      </section>
      <section className="metric-grid">
        <Metric
          icon={CircleDollarSign}
          label="Doanh thu đang quản lý"
          value={show(metrics?.revenue, money)}
          note="Từ khách đang hoạt động"
          tone="violet"
        />
        <Metric
          icon={Target}
          label="Giá trị pipeline"
          value={show(metrics?.pipeline_value, money)}
          note={`${customers.length} khách hàng`}
          tone="blue"
        />
        <Metric
          icon={UsersRound}
          label="Khách hàng hoạt động"
          value={show(metrics?.active_customers)}
          note={`${show(metrics?.at_risk_customers)} cần chú ý`}
          tone="green"
        />
        <Metric
          icon={ListTodo}
          label="Công việc đang mở"
          value={show(metrics?.open_tasks)}
          note={`${show(metrics?.overdue_tasks)} quá hạn`}
          tone="amber"
        />
      </section>
      <section className="panel wide">
        <PanelHeader title="Khách hàng gần đây" subtitle="Tình trạng quan hệ khách hàng" action="Xem tất cả" onAction={goCustomers} />
        <div className="customer-list">
          {recentCustomers.length ? (
            recentCustomers.map((customer) => (
              <div className="customer-row" key={customer.id}>
                <div className="company-avatar">{customer.company.slice(0, 2).toUpperCase()}</div>
                <div className="customer-main">
                  <strong>{customer.company}</strong>
                  <span>
                    {customer.name} · {customer.owner}
                  </span>
                </div>
                <span className={customerStatusClass[customer.status]}>{customerStatusLabel[customer.status]}</span>
                <div className="customer-value">
                  <strong>{money(customer.value)}</strong>
                  <span>Giá trị</span>
                </div>
                <ChevronRight size={17} />
              </div>
            ))
          ) : (
            <Empty text="Chưa có khách hàng" />
          )}
        </div>
      </section>
      <section className="panel">
        <PanelHeader title="Ưu tiên hôm nay" subtitle="Các việc cần hành động" action="Mở bảng" onAction={goTasks} />
        <div className="priority-list">
          {activeTasks.length ? (
            activeTasks.map((task) => (
              <div className="priority-item" key={task.id}>
                <span className={`priority-dot ${task.priority}`} />
                <div>
                  <strong>{task.title}</strong>
                  <span>
                    {task.assignee} · {formatDate(task.due_date)}
                  </span>
                </div>
                <ArrowUpRight size={16} />
              </div>
            ))
          ) : (
            <Empty text="Chưa có công việc" />
          )}
        </div>
      </section>
    </div>
  );
}
