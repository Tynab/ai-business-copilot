import type { CustomerStatus, TaskPriority, TaskStatus } from "./types";

export const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 }).format(value) + " ₫";

export const fullMoney = (value: number) => new Intl.NumberFormat("vi-VN").format(value) + " ₫";

/** Parse an ISO date ("YYYY-MM-DD") as a local calendar day, not UTC midnight. */
export function parseLocalDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export const formatDate = (value: string) => parseLocalDate(value).toLocaleDateString("vi-VN");

export const formatDateTime = (value: string) => new Date(value).toLocaleString("vi-VN");

/** Today's date as "YYYY-MM-DD" in the user's own time zone. */
export function localISODate(date: Date = new Date()): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function initials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

/** First word of a display name, used for a friendly greeting. */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

export function greeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 14) return "Chào buổi trưa";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export const customerStatusLabel: Record<CustomerStatus, string> = {
  active: "Đang hoạt động",
  at_risk: "Cần chú ý",
  lead: "Tiềm năng",
};

export const customerStatusClass: Record<CustomerStatus, string> = {
  active: "pill green",
  at_risk: "pill amber",
  lead: "pill blue",
};

export const taskStatusLabel: Record<TaskStatus, string> = {
  todo: "Cần làm",
  in_progress: "Đang thực hiện",
  done: "Hoàn thành",
};

export const priorityLabel: Record<TaskPriority, string> = {
  low: "Thấp",
  medium: "Trung bình",
  high: "Cao",
  urgent: "Khẩn cấp",
};

export function priorityText(priority: string): string {
  return priority in priorityLabel ? priorityLabel[priority as TaskPriority] : priority;
}
