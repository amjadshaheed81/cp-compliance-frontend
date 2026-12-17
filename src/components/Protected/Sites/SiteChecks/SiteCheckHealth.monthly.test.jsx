import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import SiteCheckHealth from "./SiteCheckHealth";
import { get, post } from "../../../../api";

vi.mock("react-redux", () => ({ connect: () => (component) => component }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../../../common/Header/Header", () => ({ default: () => <div /> }));
vi.mock("../../../common/BreadCrumHeader/BreadCrumHeader", () => ({ default: () => <div /> }));
vi.mock("../../../common/Sidebar/SidebarNew", () => ({ default: () => <div /> }));
vi.mock("../../../../api", () => ({ get: vi.fn(), post: vi.fn(), del: vi.fn(), postMultiPartFormData: vi.fn() }));
vi.mock("react-toastify", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const props = { siteSelectedForGlobal: { siteId: 296, siteName: "Test Site" }, loggedInUserData: { role: "Admin" } };
const issue = { checkId: 408, type: "Audit", subType: "Monthly Audit", status: "Done", repeatFrequency: "Monthly",
  startDate: "2026-10-08", dueDate: "2026-11-08", recommendedAction: "REVIEW_ONLY", problems: ["OVERDUE_BUT_DONE"] };

beforeEach(() => {
  vi.clearAllMocks();
  get.mockResolvedValue([issue]);
});

test("Monthly Audit health review explains Submit and directs renewal to View Inspection", async () => {
  render(<SiteCheckHealth {...props} />);
  fireEvent.click(await screen.findByRole("button", { name: "Review" }));
  expect(await screen.findByText(/Use Submit Audit in View Inspection/i)).toBeInTheDocument();
  expect(screen.getByText(/saves its PDF and History and locks that period/i)).toBeInTheDocument();
  expect(screen.getByText(/preserves the previous period before starting the next one/i)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Reopen Now|Open Missed Cycle|Correct Due Date/i })).not.toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

test("Annual Winter review keeps its existing recovery controls", async () => {
  get.mockResolvedValue([{ ...issue, type: "Audit", subType: "Annual Winter Audit", status: "Done", recommendedAction: "CORRECT_DUE_DATE" }]);
  render(<SiteCheckHealth {...props} />);
  fireEvent.click(await screen.findByRole("button", { name: "Review" }));
  expect(await screen.findByRole("button", { name: "Correct Due Date" })).toBeEnabled();
});
