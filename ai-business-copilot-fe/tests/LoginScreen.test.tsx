import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LoginScreen } from "@/components/LoginScreen";
import { api, ApiError } from "@/lib/api";

describe("LoginScreen", () => {
  it("does not prefill the password", () => {
    render(<LoginScreen onLogin={vi.fn()} />);
    expect(screen.getByLabelText("Mật khẩu")).toHaveValue("");
  });

  it("signs in and hands the session up", async () => {
    const user = { id: "u1", email: "admin@orbit.local", full_name: "Admin", role: "admin" as const };
    const login = vi.spyOn(api, "login").mockResolvedValue(user);
    const onLogin = vi.fn();
    const password = crypto.randomUUID();
    render(<LoginScreen onLogin={onLogin} />);
    await userEvent.type(screen.getByLabelText("Mật khẩu"), password);
    await userEvent.click(screen.getByRole("button", { name: /Đăng nhập/ }));
    expect(login).toHaveBeenCalledWith("admin@orbit.local", password);
    expect(onLogin).toHaveBeenCalledWith(user);
  });

  it("shows the server's message, such as a rate limit", async () => {
    vi.spyOn(api, "login").mockRejectedValue(new ApiError("Quá nhiều lần đăng nhập sai", 429));
    render(<LoginScreen onLogin={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: /Đăng nhập/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Quá nhiều lần đăng nhập sai");
  });

  it("toggles password visibility", async () => {
    render(<LoginScreen onLogin={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Hiện mật khẩu" }));
    expect(screen.getByLabelText("Mật khẩu")).toHaveAttribute("type", "text");
  });
});
