"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, Loader2, X } from "lucide-react";

import { ApiError, api } from "@/lib/api";
import { localISODate, priorityLabel } from "@/lib/format";
import type { ApprovalProposal, BusinessTask, TaskPriority } from "@/lib/types";

export function ApprovalModal({
  approval,
  onClose,
  onApproved,
  onRejected,
  onAlreadyHandled,
}: {
  approval: ApprovalProposal;
  onClose: () => void;
  onApproved: (task: BusinessTask) => void;
  onRejected: () => void;
  /** The server says someone already approved or rejected this proposal. */
  onAlreadyHandled: () => void;
}) {
  const initial = approval.payload;
  const [title, setTitle] = useState(String(initial.title ?? "Follow-up khách hàng"));
  const [description, setDescription] = useState(String(initial.description ?? ""));
  const [assignee, setAssignee] = useState(String(initial.assignee ?? ""));
  const [dueDate, setDueDate] = useState(String(initial.due_date ?? ""));
  const [priority, setPriority] = useState<TaskPriority>(
    (initial.priority as TaskPriority) in priorityLabel ? (initial.priority as TaskPriority) : "high",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const today = localISODate();
  const dateIsPast = Boolean(dueDate && dueDate < today);

  const approve = async () => {
    setError("");
    if (!title.trim() || !description.trim() || !assignee.trim() || !dueDate) {
      setError("Vui lòng điền đầy đủ thông tin trước khi phê duyệt.");
      return;
    }
    if (dateIsPast) {
      setError("Hạn hoàn thành không được nằm trong quá khứ.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await api.executeApproval(approval.id, {
        title: title.trim(),
        description: description.trim(),
        assignee: assignee.trim(),
        due_date: dueDate,
        priority,
      });
      onApproved(response.task);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 409) {
        onAlreadyHandled();
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Không thể tạo công việc.");
    } finally {
      setSubmitting(false);
    }
  };

  const reject = async () => {
    setError("");
    setSubmitting(true);
    try {
      await api.rejectApproval(approval.id);
      onRejected();
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 409) {
        onAlreadyHandled();
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Không thể từ chối đề xuất.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section
        className="approval-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-title"
        onKeyDown={(event) => event.key === "Escape" && onClose()}
      >
        <header>
          <div className="modal-icon">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <span>APPROVAL REQUEST</span>
            <h2 id="approval-title">Kiểm tra đề xuất công việc</h2>
            <p>Xác nhận thông tin trước khi ghi vào hệ thống.</p>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Đóng">
            <X size={19} />
          </button>
        </header>
        {dateIsPast && (
          <div className="date-warning">
            <AlertTriangle size={17} />
            <div>
              <strong>Deadline đã ở trong quá khứ</strong>
              <span>Hãy chọn một ngày từ hôm nay trở đi trước khi phê duyệt.</span>
            </div>
          </div>
        )}
        <div className="approval-form">
          <label>
            <span>Tiêu đề công việc</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
          </label>
          <label>
            <span>Nội dung follow-up</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} maxLength={2000} />
          </label>
          <div className="form-row">
            <label>
              <span>Người phụ trách</span>
              <input value={assignee} onChange={(event) => setAssignee(event.target.value)} maxLength={200} />
            </label>
            <label>
              <span>Mức ưu tiên</span>
              <select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)}>
                {(Object.keys(priorityLabel) as TaskPriority[]).map((value) => (
                  <option key={value} value={value}>
                    {priorityLabel[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <span>
              <CalendarDays size={14} /> Hạn hoàn thành
            </span>
            <input type="date" min={today} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </label>
          <div className="approval-customer">
            <span>Khách hàng</span>
            <strong>{String(initial.customer_name ?? initial.company ?? initial.customer_id ?? "Không xác định")}</strong>
          </div>
          {error && (
            <p className="form-error" role="alert">
              <AlertTriangle size={15} />
              {error}
            </p>
          )}
        </div>
        <footer>
          <button className="reject-button" onClick={reject} disabled={submitting}>
            Từ chối
          </button>
          <div>
            <button className="secondary-button" onClick={onClose} disabled={submitting}>
              Để sau
            </button>
            <button className="approve-button" onClick={approve} disabled={submitting || dateIsPast}>
              {submitting ? <Loader2 className="spin" size={17} /> : <CheckCircle2 size={17} />} Phê duyệt & tạo task
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
