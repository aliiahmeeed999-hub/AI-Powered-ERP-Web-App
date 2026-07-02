import type { CSSProperties } from "react";
import { Link, NavLink, useLocation } from "react-router";
import {
  LayoutDashboard,
  Sparkles,
  FileText,
  Truck,
  Receipt,
  Users,
  Package,
  Settings,
  History,
  MessageSquarePlus,
  type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "../brand/BrandLogo";
import {
  AI_INPUT_MODES,
  useAIMagicPageControls,
} from "@/contexts/AIMagicPageContext";

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  accent: string;
  iconBg: string;
  iconBgActive: string;
}

const navigation: NavItem[] = [
  {
    name: "Tableau de bord",
    href: "/",
    icon: LayoutDashboard,
    accent: "#635BFF",
    iconBg: "#F0EEFF",
    iconBgActive: "#E0DBFF",
  },
  {
    name: "Clients",
    href: "/clients",
    icon: Users,
    accent: "#10B981",
    iconBg: "#ECFDF5",
    iconBgActive: "#D1FAE5",
  },
  {
    name: "Produits & Services",
    href: "/products",
    icon: Package,
    accent: "#8B5CF6",
    iconBg: "#F5F3FF",
    iconBgActive: "#EDE9FE",
  },
  {
    name: "Devis",
    href: "/quotes",
    icon: FileText,
    accent: "#6366F1",
    iconBg: "#EEF2FF",
    iconBgActive: "#DDE4FF",
  },
  {
    name: "Bons de Livraison",
    href: "/delivery-notes",
    icon: Truck,
    accent: "#F59E0B",
    iconBg: "#FFFBEB",
    iconBgActive: "#FEF3C7",
  },
  {
    name: "Factures",
    href: "/invoices",
    icon: Receipt,
    accent: "#3B82F6",
    iconBg: "#EFF6FF",
    iconBgActive: "#DBEAFE",
  },
  {
    name: "Paramètres",
    href: "/settings",
    icon: Settings,
    accent: "#64748B",
    iconBg: "#F8FAFC",
    iconBgActive: "#E2E8F0",
  },
];

function NavIcon({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const Icon = item.icon;

  return (
    <div
      className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-[14px] transition-all duration-200 ease-out ${
        isActive ? "scale-[1.02] shadow-[0_6px_16px_rgba(15,23,42,0.08)]" : "group-hover:scale-[1.02] group-hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)]"
      }`}
      style={{
        background: isActive
          ? `linear-gradient(145deg, ${item.iconBgActive}, ${item.iconBg})`
          : item.iconBg,
        boxShadow: isActive ? `0 6px 16px ${item.accent}22` : undefined,
      }}
    >
      <div
        className="absolute inset-0 rounded-[14px] transition-opacity duration-200"
        style={{
          boxShadow: `inset 0 0 0 1px ${item.accent}33`,
          opacity: isActive ? 1 : 0,
        }}
      />
      <Icon
        className="relative h-[18px] w-[18px] transition-all duration-200"
        style={{ color: item.accent }}
        strokeWidth={isActive ? 2.25 : 1.75}
      />
    </div>
  );
}

function AIMagicActiveHeader() {
  return (
    <div className="px-5 pb-2 pt-1">
      <div className="relative py-2">
        <div
          className="pointer-events-none absolute -left-4 top-0 h-full w-[calc(100%+2rem)] opacity-100"
          style={{
            background:
              "radial-gradient(ellipse 80% 70% at 20% 50%, rgba(99,102,241,0.1) 0%, transparent 72%)",
          }}
        />
        <div className="relative flex items-center gap-3">
          <Sparkles
            className="h-[18px] w-[18px] shrink-0 text-[#4F46E5] drop-shadow-[0_0_8px_rgba(99,102,241,0.45)]"
            strokeWidth={2}
          />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold tracking-tight text-[#312E81] dark:text-indigo-200">
              Saisie Magique IA
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Décrivez · l&apos;IA génère tout
            </p>
          </div>
        </div>
        <div className="relative mt-3 h-0.5 w-full rounded-full bg-gradient-to-r from-[#6366F1] via-[#8B5CF6] to-[#F97316] opacity-100" />
      </div>
    </div>
  );
}

function AIMagicModeTabs({ onNavigate }: { onNavigate?: () => void }) {
  const controls = useAIMagicPageControls();

  return (
    <nav className="flex flex-col gap-1 px-3" aria-label="Mode de saisie">
      {AI_INPUT_MODES.map((mode) => {
        const Icon = mode.icon;
        const active = controls?.inputMode === mode.id;
        const disabled =
          !controls ||
          controls.busy ||
          controls.isRecording ||
          controls.aiDisabled ||
          (mode.id === "voice" && !controls.voiceAvailable);

        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => {
              controls?.switchMode(mode.id);
              onNavigate?.();
            }}
            disabled={disabled}
            aria-current={active ? "true" : undefined}
            className={`ai-magic-mode-item ai-magic-mode-item--in-nav ${
              active ? "ai-magic-mode-item--active" : ""
            }`}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
            {mode.label}
          </button>
        );
      })}
    </nav>
  );
}

function AIMagicHistoriqueSection({ onNavigate }: { onNavigate?: () => void }) {
  const controls = useAIMagicPageControls();

  return (
    <div className="px-5 py-1">
      <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
        Historique
      </p>
      <div className="flex flex-col gap-0.5">
        <Link
          to="/ai-history"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5B50D6]"
        >
          <History className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
          Historique des prompts
        </Link>
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5B50D6] disabled:opacity-50"
          onClick={() => {
            controls?.resetConversation();
            onNavigate?.();
          }}
          disabled={!controls || controls.busy || controls.isRecording}
        >
          <MessageSquarePlus className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
          Nouvelle conversation
        </button>
      </div>
    </div>
  );
}

function SidebarDivider() {
  return <div className="mx-5 border-t border-border" />;
}

function AIMagicFeatureLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="space-y-2 px-5 pb-4">
      <NavLink to="/ai-magic" className="block outline-none" onClick={onNavigate}>
        {({ isActive }) => (
          <div className="group relative py-2">
            <div
              className={`pointer-events-none absolute -left-4 top-0 h-full w-[calc(100%+2rem)] transition-opacity duration-500 ${
                isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              }`}
              style={{
                background:
                  "radial-gradient(ellipse 80% 70% at 20% 50%, rgba(99,102,241,0.1) 0%, transparent 72%)",
              }}
            />

            <div className="relative flex items-center gap-3">
              <Sparkles
                className={`h-[18px] w-[18px] shrink-0 transition-all duration-300 ${
                  isActive
                    ? "text-[#4F46E5] drop-shadow-[0_0_8px_rgba(99,102,241,0.45)]"
                    : "text-[#6366F1] group-hover:text-[#4F46E5]"
                }`}
                strokeWidth={2}
              />
              <div className="min-w-0">
                <p
                  className={`text-[15px] font-semibold tracking-tight transition-colors duration-200 ${
                    isActive ? "text-[#312E81] dark:text-indigo-200" : "text-foreground group-hover:text-[#312E81] dark:group-hover:text-indigo-200"
                  }`}
                >
                  Saisie Magique IA
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  Décrivez · l&apos;IA génère tout
                </p>
              </div>
            </div>

            <div
              className={`relative mt-3 h-0.5 rounded-full bg-gradient-to-r from-[#6366F1] via-[#8B5CF6] to-[#F97316] transition-all duration-500 ease-out ${
                isActive ? "w-full opacity-100" : "w-6 opacity-80 group-hover:w-full group-hover:opacity-100"
              }`}
            />
          </div>
        )}
      </NavLink>
      <NavLink
        to="/ai-history"
        onClick={onNavigate}
        className={({ isActive }) =>
          `flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
            isActive
              ? "bg-primary/10 font-medium text-primary"
              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
          }`
        }
      >
        <History className="h-3.5 w-3.5 shrink-0" />
        Historique des prompts
      </NavLink>
    </div>
  );
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const isAiMagic = location.pathname === "/ai-magic";

  return (
    <>
      <div className="shrink-0 px-5 pt-6 pb-2">
        <NavLink to="/" className="mb-5 block transition-opacity hover:opacity-90" onClick={onNavigate}>
          <BrandLogo size="md" className="w-full" />
        </NavLink>
      </div>

      <div className="shrink-0">
        {isAiMagic ? (
          <div className="space-y-4">
            <AIMagicActiveHeader />
            <AIMagicModeTabs onNavigate={onNavigate} />
            <SidebarDivider />
            <AIMagicHistoriqueSection onNavigate={onNavigate} />
            <SidebarDivider />
          </div>
        ) : (
          <AIMagicFeatureLink onNavigate={onNavigate} />
        )}
      </div>

      <nav className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-5 pb-6 pt-1">
        <p className="mb-3 px-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          Menu
        </p>
        {navigation.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            end={item.href === "/"}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex min-h-[52px] items-center gap-3.5 rounded-[16px] px-3 text-sm font-medium transition-all duration-200 ${
                isActive
                  ? "bg-[#EEF0FF] text-[#1E3A8A] shadow-[inset_3px_0_0_0_var(--nav-accent)] dark:bg-indigo-950/40 dark:text-indigo-200"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`
            }
            style={({ isActive }) =>
              isActive ? ({ "--nav-accent": item.accent } as CSSProperties) : undefined
            }
          >
            {({ isActive }) => (
              <>
                <NavIcon item={item} isActive={isActive} />
                <span className="flex-1 text-sm leading-snug">{item.name}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col overflow-hidden border-r border-border bg-card text-foreground dark:bg-[#0B0F1A] md:flex print:hidden">
      <SidebarNav />
    </aside>
  );
}
