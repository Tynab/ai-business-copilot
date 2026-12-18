import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Customers } from "@/components/Customers";
import { api } from "@/lib/api";
import type { Customer } from "@/lib/types";

const CUSTOMERS: Customer[] = [
  {
    id: "c1",
    name: "An",
    company: "Alpha",
    email: "an@alpha.vn",
    phone: "",
    status: "active",
    value: 1_000_000,
    last_contact: "2026-11-01",
    owner: "Bình",
  },
  {
    id: "c2",
    name: "Chi",
    company: "Beta",
    email: "chi@beta.vn",
    phone: "",
    status: "lead",
    value: 0,
    last_contact: "2026-10-01",
    owner: "Dũng",
  },
];

describe("Customers", () => {
  it("filters by owner as well as name", async () => {
    render(<Customers customers={CUSTOMERS} canEdit onCreated={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Tìm khách hàng"), "dũng");
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
  });

  it("shows an empty state when nothing matches", async () => {
    render(<Customers customers={CUSTOMERS} canEdit onCreated={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Tìm khách hàng"), "zzz");
    expect(screen.getByText("Không tìm thấy khách hàng")).toBeInTheDocument();
  });

  it("hides the add button for viewers", () => {
    render(<Customers customers={CUSTOMERS} canEdit={false} onCreated={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Thêm khách hàng/ })).not.toBeInTheDocument();
  });

  it("creates a customer from the form", async () => {
    const created = { ...CUSTOMERS[0], id: "c3", company: "Gamma" };
    const createCustomer = vi.spyOn(api, "createCustomer").mockResolvedValue(created);
    const onCreated = vi.fn();
    render(<Customers customers={CUSTOMERS} canEdit onCreated={onCreated} />);
    await userEvent.click(screen.getByRole("button", { name: /Thêm khách hàng/ }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(screen.getByLabelText("Người liên hệ"), "Giang");
    await userEvent.type(screen.getByLabelText("Công ty"), "Gamma");
    await userEvent.type(screen.getByLabelText("Email"), "giang@gamma.vn");
    await userEvent.click(screen.getAllByRole("button", { name: /Thêm khách hàng/ }).at(-1)!);
    expect(createCustomer).toHaveBeenCalledWith(expect.objectContaining({ company: "Gamma", owner: "Chưa phân công", status: "lead" }));
    expect(onCreated).toHaveBeenCalledWith(created);
    expect(dialog).not.toBeInTheDocument();
  });
});
