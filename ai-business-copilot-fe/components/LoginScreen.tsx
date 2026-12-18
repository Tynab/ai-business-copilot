"use client";

import { useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, Command, Eye, EyeOff, Loader2, LockKeyhole, Sparkles } from "lucide-react";

import { api } from "@/lib/api";
import type { SessionUser } from "@/lib/types";

const SHOW_DEMO_ACCOUNTS = process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS !== "false";

export function LoginScreen({ onLogin }: { onLogin: (user: SessionUser) => void }) {
  const [email, setEmail] = useState(SHOW_DEMO_ACCOUNTS ? "admin@orbit.local" : "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      onLogin(await api.login(email, password));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể đăng nhập.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="login-brand-content">
          <div className="brand login-logo">
            <div className="brand-mark">
              <Command size={21} />
            </div>
            <div>
              <strong>Orbit</strong>
              <span>BUSINESS OS</span>
            </div>
          </div>
          <span className="hero-kicker">
            <Sparkles size={14} /> AI BUSINESS COPILOT
          </span>
          <h1>
            Điều hành doanh nghiệp
            <br />
            trong một không gian.
          </h1>
          <p>Theo dõi khách hàng, công việc, báo cáo và ra quyết định cùng AI Copilot.</p>
          <div className="login-features">
            <span>
              <CheckCircle2 size={16} /> Dữ liệu vận hành tập trung
            </span>
            <span>
              <CheckCircle2 size={16} /> Phân quyền theo vai trò
            </span>
            <span>
              <CheckCircle2 size={16} /> Hành động AI có phê duyệt
            </span>
          </div>
        </div>
        <div className="login-orbit">
          <i />
          <i />
          <div>
            <Bot size={34} />
          </div>
        </div>
      </section>
      <section className="login-form-side">
        <form className="login-card" onSubmit={submit}>
          <div className="login-lock">
            <LockKeyhole size={22} />
          </div>
          <span className="eyebrow">WELCOME BACK</span>
          <h2>Đăng nhập vào Orbit</h2>
          <p>Sử dụng tài khoản được quản trị viên cung cấp.</p>
          <label>
            <span>Email công việc</span>
            <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label>
            <span>Mật khẩu</span>
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          {error && (
            <p className="login-error" role="alert">
              <AlertTriangle size={15} />
              {error}
            </p>
          )}
          <button className="login-submit" disabled={loading}>
            {loading ? <Loader2 className="spin" size={18} /> : <LockKeyhole size={17} />} Đăng nhập
          </button>
          {SHOW_DEMO_ACCOUNTS && (
            <div className="demo-accounts">
              <strong>Tài khoản demo</strong>
              <span>admin / manager / sales / viewer @orbit.local</span>
              <span>Mỗi tài khoản có mật khẩu riêng: xem SEED_USER_PASSWORD, SEED_PASSWORD_* trong .env hoặc log backend</span>
            </div>
          )}
        </form>
      </section>
    </main>
  );
}
