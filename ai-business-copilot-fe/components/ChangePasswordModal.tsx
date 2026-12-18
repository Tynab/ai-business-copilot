"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, KeyRound, Loader2, X } from "lucide-react";

import { api } from "@/lib/api";

const MIN_LENGTH = 12;

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (next.length < MIN_LENGTH) {
      setError(`Mật khẩu mới cần ít nhất ${MIN_LENGTH} ký tự.`);
      return;
    }
    if (next !== confirm) {
      setError("Hai lần nhập mật khẩu mới chưa khớp.");
      return;
    }
    setSubmitting(true);
    try {
      await api.changePassword(current, next);
      setDone(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể đổi mật khẩu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !submitting && onClose()}
    >
      <form
        className="approval-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-title"
        onSubmit={submit}
        onKeyDown={(event) => event.key === "Escape" && !submitting && onClose()}
      >
        <header>
          <div className="modal-icon">
            <KeyRound size={22} />
          </div>
          <div>
            <span>TÀI KHOẢN</span>
            <h2 id="password-title">Đổi mật khẩu</h2>
            <p>Mật khẩu mới có hiệu lực từ lần đăng nhập sau.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng" disabled={submitting}>
            <X size={19} />
          </button>
        </header>
        {done ? (
          <div className="approval-form">
            <p role="status">
              <CheckCircle2 size={15} /> Đã đổi mật khẩu.
            </p>
          </div>
        ) : (
          <div className="approval-form">
            <label>
              <span>Mật khẩu hiện tại</span>
              <input
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                maxLength={128}
                autoFocus
              />
            </label>
            <label>
              <span>Mật khẩu mới</span>
              <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} maxLength={128} />
            </label>
            <label>
              <span>Nhập lại mật khẩu mới</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                maxLength={128}
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                <AlertTriangle size={15} />
                {error}
              </p>
            )}
          </div>
        )}
        <footer>
          <div />
          <div>
            <button type="button" className="secondary-button" onClick={onClose} disabled={submitting}>
              {done ? "Đóng" : "Huỷ"}
            </button>
            {!done && (
              <button type="submit" className="approve-button" disabled={submitting || !current || !next || !confirm}>
                {submitting ? <Loader2 className="spin" size={17} /> : <KeyRound size={17} />} Đổi mật khẩu
              </button>
            )}
          </div>
        </footer>
      </form>
    </div>
  );
}
