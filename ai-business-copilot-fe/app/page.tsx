"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Command, Loader2, Menu, RefreshCw, Search } from "lucide-react";

import { Activity } from "@/components/Activity";
import { Copilot } from "@/components/Copilot";
import { Customers } from "@/components/Customers";
import { LoginScreen } from "@/components/LoginScreen";
import { Overview } from "@/components/Overview";
import { Reports } from "@/components/Reports";
import { Sidebar } from "@/components/Sidebar";
import { Tasks } from "@/components/Tasks";
import { api, isUnauthorized } from "@/lib/api";
import { initials } from "@/lib/format";
import {
  canApprove,
  canWrite,
  type AuditLog,
  type BusinessTask,
  type Customer,
  type DashboardMetrics,
  type NotificationItem,
  type OperationsReport,
  type SessionUser,
  type View,
} from "@/lib/types";

const REFRESH_INTERVAL_MS = 60_000;

const TITLES: Record<View, [string, string]> = {
  overview: ["Tổng quan", "Theo dõi sức khỏe doanh nghiệp trong một màn hình."],
  customers: ["Khách hàng", "Quản lý quan hệ và phát hiện cơ hội tăng trưởng."],
  tasks: ["Công việc", "Điều phối ưu tiên của đội ngũ theo thời gian thực."],
  reports: ["Báo cáo", "Phân tích danh mục khách hàng và hiệu suất vận hành."],
  activity: ["Hoạt động", "Theo dõi thông báo và lịch sử thay đổi trong hệ thống."],
  copilot: ["AI Copilot", "Hỏi dữ liệu, tìm insight và đề xuất hành động."],
};

export default function Home() {
  const [session, setSession] = useState<SessionUser | null | undefined>(undefined);
  const [view, setView] = useState<View>("overview");
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tasks, setTasks] = useState<BusinessTask[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [report, setReport] = useState<OperationsReport>();
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [mobileNav, setMobileNav] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const showAudit = session ? canApprove(session.role) : false;
  // Only the newest load may write to state: an older response that arrives late
  // (or one that finishes after logout) is dropped instead of overwriting newer data.
  const loadSeq = useRef(0);
  const loading = useRef(false);

  const loadData = useCallback(async () => {
    const seq = ++loadSeq.current;
    loading.current = true;
    setRefreshing(true);
    const results = await Promise.allSettled([
      api.dashboard(),
      api.customers(),
      api.tasks(),
      api.notifications(),
      api.operationsReport(),
      showAudit ? api.auditLogs() : Promise.resolve<AuditLog[]>([]),
    ]);
    if (seq !== loadSeq.current) return;
    loading.current = false;
    setRefreshing(false);
    const [metricResult, customerResult, taskResult, notificationResult, reportResult, auditResult] = results;
    const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
    const failure = failures[0];
    if (failures.some((result) => isUnauthorized(result.reason))) {
      setSession(null);
      return;
    }
    if (metricResult.status === "fulfilled") setMetrics(metricResult.value);
    if (customerResult.status === "fulfilled") setCustomers(customerResult.value);
    if (taskResult.status === "fulfilled") setTasks(taskResult.value);
    if (notificationResult.status === "fulfilled") setNotifications(notificationResult.value);
    if (reportResult.status === "fulfilled") setReport(reportResult.value);
    if (auditResult.status === "fulfilled") setAudits(auditResult.value);
    setLoadError(failure ? (failure.reason instanceof Error ? failure.reason.message : "Không tải được dữ liệu.") : "");
  }, [showAudit]);

  useEffect(() => {
    api
      .me()
      .then(setSession)
      .catch(() => setSession(null));
  }, []);

  useEffect(() => {
    if (!session) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading remote data into state is the point of this effect
    void loadData();
    // Background refreshes skip a turn while a load is still running.
    const refreshInBackground = () => {
      if (!loading.current) void loadData();
    };
    const timer = window.setInterval(refreshInBackground, REFRESH_INTERVAL_MS);
    const onFocus = refreshInBackground;
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [loadData, session]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setView("customers");
        setMobileNav(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navigate = (next: View) => {
    setView(next);
    setMobileNav(false);
  };

  const logout = async () => {
    // Discard any load still in flight so it cannot repopulate the signed-out screen.
    loadSeq.current++;
    loading.current = false;
    setRefreshing(false);
    try {
      await api.logout();
    } catch {
      // The cookie is cleared server-side when reachable; the UI signs out either way.
    } finally {
      setSession(null);
      setMetrics(null);
      setCustomers([]);
      setTasks([]);
      setNotifications([]);
      setReport(undefined);
      setAudits([]);
      setView("overview");
    }
  };

  if (session === undefined) {
    return (
      <div className="auth-loading">
        <div className="brand-mark">
          <Command size={22} />
        </div>
        <Loader2 className="spin" size={22} />
      </div>
    );
  }
  if (session === null) return <LoginScreen onLogin={setSession} />;

  const writer = canWrite(session.role);
  const approver = canApprove(session.role);

  return (
    <div className="app-shell">
      <Sidebar view={view} navigate={navigate} open={mobileNav} close={() => setMobileNav(false)} session={session} onLogout={logout} />
      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Mở menu">
            <Menu size={20} />
          </button>
          <div>
            <p className="eyebrow">ORBIT WORKSPACE</p>
            <h1>{TITLES[view][0]}</h1>
            <p className="subtitle">{TITLES[view][1]}</p>
          </div>
          <div className="top-actions">
            <button className="search-button" onClick={() => navigate("customers")} title="Tìm khách hàng (Ctrl/⌘ + K)">
              <Search size={17} />
              <span>Tìm kiếm</span>
              <kbd>⌘ K</kbd>
            </button>
            <button className="icon-button" onClick={() => void loadData()} aria-label="Làm mới dữ liệu" disabled={refreshing}>
              <RefreshCw size={17} className={refreshing ? "spin" : undefined} />
            </button>
            <div className="avatar" title={session.full_name}>
              {initials(session.full_name)}
            </div>
          </div>
        </header>
        {loadError && (
          <div className="offline-banner" role="alert">
            <AlertTriangle size={16} /> Không tải được một phần dữ liệu: {loadError}. Kiểm tra backend rồi bấm làm mới.
          </div>
        )}
        {view === "overview" && (
          <Overview
            userName={session.full_name}
            metrics={metrics}
            customers={customers}
            tasks={tasks}
            goCopilot={() => navigate("copilot")}
            goCustomers={() => navigate("customers")}
            goTasks={() => navigate("tasks")}
          />
        )}
        {view === "customers" && <Customers customers={customers} canEdit={writer} onCreated={() => void loadData()} />}
        {view === "tasks" && <Tasks tasks={tasks} setTasks={setTasks} canEdit={writer} onChanged={() => void loadData()} />}
        {view === "reports" && <Reports report={report} />}
        {view === "activity" && <Activity notifications={notifications} audits={audits} showAudit={approver} />}
        {view === "copilot" && (
          <Copilot
            userName={session.full_name}
            canApprove={approver}
            onTaskCreated={(task) => {
              setTasks((current) => [...current, task]);
              void loadData();
            }}
          />
        )}
      </main>
    </div>
  );
}
