import { Outlet, useLocation } from "react-router";
import { Sidebar, SidebarNav } from "./Sidebar";
import { TopNav } from "./TopNav";
import { MobileNavProvider, useMobileNav } from "@/contexts/MobileNavContext";
import { AIMagicPageProvider } from "@/contexts/AIMagicPageContext";
import { Sheet, SheetContent, SheetTitle } from "../ui/sheet";

function MainLayoutContent() {
  const { open, setOpen, close } = useMobileNav();
  const location = useLocation();
  const isAiMagic = location.pathname === "/ai-magic";

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
      <Sidebar />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className="w-[min(100vw-1rem,280px)] max-w-[85vw] gap-0 overflow-hidden border-r p-0 md:hidden"
        >
          <SheetTitle className="sr-only">Menu de navigation</SheetTitle>
          <aside className="flex h-full flex-col overflow-hidden bg-card text-foreground dark:bg-[#0B0F1A]">
            <SidebarNav onNavigate={close} />
          </aside>
        </SheetContent>
      </Sheet>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden print:block print:overflow-visible">
        <TopNav />
        <main
          className={
            isAiMagic
              ? "flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F7F7F5] print:overflow-visible print:bg-white"
              : "min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-background print:overflow-visible print:bg-white"
          }
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function MainLayout() {
  return (
    <MobileNavProvider>
      <AIMagicPageProvider>
        <MainLayoutContent />
      </AIMagicPageProvider>
    </MobileNavProvider>
  );
}
