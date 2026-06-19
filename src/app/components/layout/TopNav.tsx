import { useEffect, useRef, useState } from "react";
import { Search, Loader2, LogOut, Settings, User } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { Input } from "../ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { globalSearch } from "@/services/platformService";
import { useAuth } from "@/contexts/AuthContext";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationsPopover } from "./NotificationsPopover";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/ai-magic": "Saisie Magique IA",
  "/ai-history": "Historique des prompts",
  "/clients": "Clients",
  "/products": "Produits & Services",
  "/quotes": "Devis",
  "/delivery-notes": "Bons de Livraison",
  "/invoices": "Factures",
  "/profile": "Mon profil",
  "/settings": "Paramètres",
};

type SearchResult = {
  id?: string;
  title: string;
  subtitle?: string;
  type: string;
  href: string;
};

export function TopNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const pageTitle = pageTitles[location.pathname] ?? "Dashboard";

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    const timer = setTimeout(() => {
      globalSearch(trimmed)
        .then((res) => setResults(res.results))
        .catch(() => setResults([]))
        .finally(() => setSearchLoading(false));
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleResultClick = (result: SearchResult) => {
    setQuery("");
    setResults([]);
    setShowResults(false);
    navigate(result.href);
  };

  const userInitial = user?.name?.charAt(0).toUpperCase() ?? "?";

  return (
    <header className="sticky top-0 z-20 flex h-[80px] shrink-0 items-center justify-between gap-6 border-b border-border bg-background/95 px-6 backdrop-blur-sm print:hidden">
      <div className="flex items-center gap-6">
        <div>
          <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Page</p>
          <h2 className="text-[24px] font-semibold text-foreground">{pageTitle}</h2>
        </div>
        <div className="relative w-[340px]" ref={searchRef}>
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Rechercher…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowResults(true);
            }}
            onFocus={() => setShowResults(true)}
            className="h-12 rounded-[18px] border-border bg-card pl-12 pr-4 text-sm shadow-sm"
          />
          {searchLoading && (
            <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          )}
          {showResults && query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[320px] overflow-y-auto rounded-[18px] border border-border bg-popover shadow-lg">
              {searchLoading && results.length === 0 ? (
                <div className="flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Recherche…
                </div>
              ) : results.length > 0 ? (
                results.map((result, i) => (
                  <button
                    key={`${result.type}-${result.id ?? result.title}-${i}`}
                    type="button"
                    onClick={() => handleResultClick(result)}
                    className="flex w-full flex-col gap-0.5 border-b border-border px-4 py-3 text-left last:border-b-0 hover:bg-accent/50"
                  >
                    <span className="text-sm font-medium text-foreground">{result.title}</span>
                    {result.subtitle && (
                      <span className="text-xs text-muted-foreground">{result.subtitle}</span>
                    )}
                    <span className="text-[10px] uppercase tracking-wider text-primary">{result.type}</span>
                  </button>
                ))
              ) : (
                <p className="p-4 text-sm text-muted-foreground">Aucun résultat</p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <ThemeToggle />
        <NotificationsPopover />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title={user?.name ?? "Profil"}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary ring-2 ring-transparent transition hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-primary/30 data-[state=open]:ring-primary/30"
            >
              {userInitial}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 rounded-[18px] border-border p-2 shadow-lg">
            <DropdownMenuLabel className="px-3 py-2">
              <p className="truncate text-sm font-semibold text-foreground">{user?.name}</p>
              <p className="truncate text-xs font-normal text-muted-foreground">{user?.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-border" />
            <DropdownMenuItem
              onClick={() => navigate("/profile")}
              className="cursor-pointer rounded-[12px] px-3 py-2.5 text-foreground focus:bg-accent"
            >
              <User className="h-4 w-4 text-primary" />
              Mon profil
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => navigate("/settings")}
              className="cursor-pointer rounded-[12px] px-3 py-2.5 text-foreground focus:bg-accent"
            >
              <Settings className="h-4 w-4 text-muted-foreground" />
              Paramètres
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-border" />
            <DropdownMenuItem
              variant="destructive"
              onClick={logout}
              className="cursor-pointer rounded-[12px] px-3 py-2.5 focus:bg-destructive/10"
            >
              <LogOut className="h-4 w-4" />
              Déconnexion
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
