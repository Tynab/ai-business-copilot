"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Search, UserPlus, UsersRound, X } from "lucide-react";

import { api } from "@/lib/api";
import { customerStatusClass, customerStatusLabel, formatDate, fullMoney } from "@/lib/format";
import type { Customer, CustomerInput, CustomerStatus } from "@/lib/types";

import { Empty } from "./ui";

export function Customers({
  customers,
  canEdit,
  onCreated,
}: {
  customers: Customer[];
  canEdit: boolean;
  onCreated: (customer: Customer) => void;
}) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const needle = query.trim().toLowerCase();
  const filtered = customers.filter((c) => `${c.name} ${c.company} ${c.email} ${c.owner}`.toLowerCase().includes(needle));

  return (
    <section className="panel page-panel">
      <div className="section-toolbar">
        <div className="field-search">
          <Search size={17} />
          <input
            autoFocus
            aria-label="Tìm khách hàng"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm tên, công ty, email hoặc người phụ trách..."
          />
        </div>
        {canEdit && (
          <button className="primary-button" onClick={() => setCreating(true)}>
            <UsersRound size={17} /> Thêm khách hàng
          </button>
        )}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Khách hàng</th>
              <th>Trạng thái</th>
              <th>Giá trị</th>
              <th>Liên hệ gần nhất</th>
              <th>Phụ trách</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((customer) => (
              <tr key={customer.id}>
                <td>
                  <div className="table-person">
                    <div className="company-avatar">{customer.company.slice(0, 2).toUpperCase()}</div>
                    <div>
                      <strong>{customer.company}</strong>
                      <span>
                        {customer.name} · {customer.email}
                      </span>
                    </div>
                  </div>
                </td>
                <td>
                  <span className={customerStatusClass[customer.status]}>{customerStatusLabel[customer.status]}</span>
                </td>
                <td>
                  <strong>{fullMoney(customer.value)}</strong>
                </td>
                <td>{formatDate(customer.last_contact)}</td>
                <td>{customer.owner}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <Empty text="Không tìm thấy khách hàng" />}
      </div>
      {creating && (
        <CustomerFormModal
          onClose={() => setCreating(false)}
          onCreated={(customer) => {
            setCreating(false);
            onCreated(customer);
          }}
        />
      )}
    </section>
  );
}

const EMPTY_FORM: CustomerInput = { name: "", company: "", email: "", phone: "", status: "lead", value: 0, owner: "" };

export function CustomerFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: (customer: Customer) => void }) {
  const [form, setForm] = useState<CustomerInput>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const update = <K extends keyof CustomerInput>(key: K, value: CustomerInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!form.name.trim() || !form.company.trim() || !form.email.trim()) {
      setError("Vui lòng nhập tên, công ty và email.");
      return;
    }
    setSubmitting(true);
    try {
      onCreated(await api.createCustomer({ ...form, owner: form.owner.trim() || "Chưa phân công" }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể thêm khách hàng.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form
        className="approval-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-form-title"
        onSubmit={submit}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
      >
        <header>
          <div className="modal-icon">
            <UserPlus size={22} />
          </div>
          <div>
            <span>KHÁCH HÀNG MỚI</span>
            <h2 id="customer-form-title">Thêm khách hàng</h2>
            <p>Thông tin sẽ được ghi vào CRM và audit log.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng">
            <X size={19} />
          </button>
        </header>
        <div className="approval-form">
          <div className="form-row">
            <label>
              <span>Người liên hệ</span>
              <input value={form.name} onChange={(event) => update("name", event.target.value)} required maxLength={200} />
            </label>
            <label>
              <span>Công ty</span>
              <input value={form.company} onChange={(event) => update("company", event.target.value)} required maxLength={200} />
            </label>
          </div>
          <div className="form-row">
            <label>
              <span>Email</span>
              <input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} required maxLength={254} />
            </label>
            <label>
              <span>Điện thoại</span>
              <input value={form.phone} onChange={(event) => update("phone", event.target.value)} maxLength={32} />
            </label>
          </div>
          <div className="form-row">
            <label>
              <span>Trạng thái</span>
              <select value={form.status} onChange={(event) => update("status", event.target.value as CustomerStatus)}>
                {(Object.keys(customerStatusLabel) as CustomerStatus[]).map((status) => (
                  <option key={status} value={status}>
                    {customerStatusLabel[status]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Giá trị (₫)</span>
              <input
                type="number"
                min={0}
                step={1000000}
                value={form.value}
                onChange={(event) => update("value", Math.max(0, Number(event.target.value) || 0))}
              />
            </label>
          </div>
          <label>
            <span>Người phụ trách</span>
            <input
              value={form.owner}
              onChange={(event) => update("owner", event.target.value)}
              placeholder="Chưa phân công"
              maxLength={200}
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              <AlertTriangle size={15} />
              {error}
            </p>
          )}
        </div>
        <footer>
          <span />
          <div>
            <button type="button" className="secondary-button" onClick={onClose} disabled={submitting}>
              Huỷ
            </button>
            <button type="submit" className="approve-button" disabled={submitting}>
              {submitting ? <Loader2 className="spin" size={17} /> : <UserPlus size={17} />} Thêm khách hàng
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
