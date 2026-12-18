import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ChangePasswordModal } from "@/components/ChangePasswordModal";
import { api, ApiError } from "@/lib/api";

const fill = async (current: string, next: string, confirm = next) => {
  await userEvent.type(screen.getByLabelText("Mật khẩu hiện tại"), current);
  await userEvent.type(screen.getByLabelText("Mật khẩu mới"), next);
  await userEvent.type(screen.getByLabelText("Nhập lại mật khẩu mới"), confirm);
  await userEvent.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));
};

describe("ChangePasswordModal", () => {
  it("changes the password", async () => {
    const change = vi.spyOn(api, "changePassword").mockResolvedValue(undefined);
    render(<ChangePasswordModal onClose={vi.fn()} />);
    await fill("old-password", "a-new-password-123");
    expect(change).toHaveBeenCalledWith("old-password", "a-new-password-123");
    expect(await screen.findByRole("status")).toHaveTextContent("Đã đổi mật khẩu");
  });

  it("checks length and confirmation before calling the server", async () => {
    const change = vi.spyOn(api, "changePassword");
    render(<ChangePasswordModal onClose={vi.fn()} />);
    await fill("old-password", "short");
    expect(screen.getByRole("alert")).toHaveTextContent("ít nhất 12");
    await userEvent.clear(screen.getByLabelText("Mật khẩu mới"));
    await userEvent.type(screen.getByLabelText("Mật khẩu mới"), "a-new-password-123");
    await userEvent.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));
    expect(screen.getByRole("alert")).toHaveTextContent("chưa khớp");
    expect(change).not.toHaveBeenCalled();
  });

  it("shows the server's error", async () => {
    vi.spyOn(api, "changePassword").mockRejectedValue(new ApiError("Mật khẩu hiện tại không đúng", 400));
    render(<ChangePasswordModal onClose={vi.fn()} />);
    await fill("wrong", "a-new-password-123");
    expect(await screen.findByRole("alert")).toHaveTextContent("Mật khẩu hiện tại không đúng");
  });
});
