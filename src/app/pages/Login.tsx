import { useEffect, useState, type ReactNode } from "react";

import { useNavigate, useLocation } from "react-router";

import { Loader2, Mail, Lock, User } from "lucide-react";

import { toast } from "sonner";

import { login, register } from "@/services/authService";

import { useAuth } from "@/contexts/AuthContext";

import { clearToken, getToken } from "@/services/api";

import { LoginBrandHero, BrandLogo } from "../components/brand/BrandLogo";



function UnderlineField({

  icon,

  id,

  type = "text",

  placeholder,

  value,

  onChange,

  required,

  autoComplete,

  minLength,

}: {

  icon: ReactNode;

  id: string;

  type?: string;

  placeholder: string;

  value: string;

  onChange: (v: string) => void;

  required?: boolean;

  autoComplete?: string;

  minLength?: number;

}) {

  return (

    <div className="group flex items-center gap-3 border-b border-border pb-3 transition-colors focus-within:border-primary">

      <span className="text-muted-foreground transition-colors group-focus-within:text-primary">

        {icon}

      </span>

      <input

        id={id}

        type={type}

        placeholder={placeholder}

        value={value}

        onChange={(e) => onChange(e.target.value)}

        required={required}

        autoComplete={autoComplete}

        minLength={minLength}

        className="w-full border-0 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"

      />

    </div>

  );

}



export function Login() {

  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? "/";

  const { setUser, user, loading: authLoading } = useAuth();

  const [isRegister, setIsRegister] = useState(false);

  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [name, setName] = useState("");

  const [dbReady, setDbReady] = useState<boolean | null>(null);



  useEffect(() => {

    if (!authLoading && getToken() && user) {

      navigate(redirectTo, { replace: true });

    }

  }, [authLoading, user, navigate]);



  useEffect(() => {

    if (!authLoading && !user && getToken()) {

      clearToken();

    }

  }, [authLoading, user]);



  useEffect(() => {

    fetch("/api/health")

      .then((res) => res.json())

      .then((data: { postgres?: boolean }) => setDbReady(Boolean(data.postgres)))

      .catch(() => setDbReady(false));

  }, []);



  const handleSubmit = async (e: React.FormEvent) => {

    e.preventDefault();

    setLoading(true);

    try {

      const res = isRegister

        ? await register(email, password, name)

        : await login(email, password);

      setUser(res.user);

      toast.success(`Bienvenue, ${res.user.name}`);

      navigate(redirectTo, { replace: true });

    } catch (err) {

      toast.error(err instanceof Error ? err.message : "Erreur de connexion");

    } finally {

      setLoading(false);

    }

  };



  return (

    <div className="flex min-h-screen flex-col bg-background text-foreground lg:flex-row">

      {/* Left — form */}

      <div className="flex w-full flex-1 flex-col bg-card lg:w-1/2">

        <div className="px-8 pt-8 sm:px-14 lg:px-16 xl:px-24">

          <BrandLogo size="sm" />

        </div>

        <div className="flex flex-1 flex-col justify-center px-8 pb-12 sm:px-14 lg:px-16 xl:px-24 lg:pt-0">

          <h2 className="text-[22px] font-normal text-muted-foreground">

            {isRegister ? "Créer un compte" : "Commencer"}

          </h2>



          {dbReady === false && (

            <p className="erp-alert-warning mt-4">

              Base de données hors ligne. Démarrez Docker Desktop puis exécutez{" "}

              <code>npm run docker:up</code> et redémarrez le serveur.

            </p>

          )}



          <form onSubmit={handleSubmit} className="mt-14 space-y-9">

            {isRegister && (

              <UnderlineField

                id="name"

                icon={<User className="h-[18px] w-[18px]" strokeWidth={1.5} />}

                placeholder="Nom complet"

                value={name}

                onChange={setName}

                required

              />

            )}



            <UnderlineField

              id="email"

              type="email"

              icon={<Mail className="h-[18px] w-[18px]" strokeWidth={1.5} />}

              placeholder="Email"

              value={email}

              onChange={setEmail}

              required

              autoComplete="email"

            />



            <UnderlineField

              id="password"

              type="password"

              icon={<Lock className="h-[18px] w-[18px]" strokeWidth={1.5} />}

              placeholder="Mot de passe"

              value={password}

              onChange={setPassword}

              required

              minLength={8}

              autoComplete={isRegister ? "new-password" : "current-password"}

            />



            <div className="flex flex-col-reverse gap-4 pt-6 sm:flex-row sm:items-end sm:justify-between">

              <button

                type="button"

                onClick={() => setIsRegister(!isRegister)}

                className="text-center text-sm text-muted-foreground transition hover:text-primary sm:text-left"

              >

                {isRegister ? "Déjà inscrit ? Se connecter" : "Pas de compte ? S'inscrire"}

              </button>



              <button

                type="submit"

                disabled={loading}

                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#14B8A6] px-8 text-sm font-semibold uppercase tracking-wide text-white shadow-[0_8px_24px_rgba(20,184,166,0.35)] transition hover:shadow-[0_12px_28px_rgba(20,184,166,0.45)] hover:brightness-105 disabled:opacity-70 sm:w-auto sm:min-w-[130px]"

              >

                {loading ? (

                  <Loader2 className="h-5 w-5 animate-spin" />

                ) : isRegister ? (

                  "S'inscrire"

                ) : (

                  "Se connecter"

                )}

              </button>

            </div>

          </form>

        </div>

      </div>



      {/* Right — branding */}

      <div className="relative flex min-h-[320px] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#8B5CF6] via-[#6366F1] to-[#4338CA] px-8 py-14 text-white lg:min-h-screen lg:w-1/2">

        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.1),transparent_45%)]" />



        <div className="relative z-10 flex flex-col items-center text-center">

          <p className="text-[11px] font-medium uppercase tracking-[0.35em] text-white/80">

            Bienvenue sur

          </p>



          <div className="mt-4 mb-6">

            <LoginBrandHero />

          </div>



          <p className="max-w-[320px] text-sm leading-relaxed text-white/85">

            Gérez devis, livraisons et factures avec la saisie magique

            propulsée par l&apos;intelligence artificielle.

          </p>

        </div>



        <p className="absolute bottom-6 text-[10px] uppercase tracking-[0.2em] text-white/50">

          Info Job Services · ERP Maroc

        </p>

      </div>

    </div>

  );

}

