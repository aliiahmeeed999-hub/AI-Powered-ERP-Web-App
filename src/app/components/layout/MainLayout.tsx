import { Outlet } from "react-router";
import { Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";

export function MainLayout() {
  return (
    <div className="flex h-screen w-full overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden print:block print:overflow-visible">
        <TopNav />
        <main className="min-h-0 flex-1 overflow-y-auto bg-background print:overflow-visible print:bg-white">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
