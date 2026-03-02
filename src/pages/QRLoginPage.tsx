import { useNavigate } from "react-router-dom";
import { useState, useEffect, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Smartphone, Shield, RefreshCw, Loader2, Mail, Eye, EyeOff, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { verifyQrOtp, loginApi } from "@/lib/api";
import { resetPusher } from "@/lib/pusher";

type LoginMethod = "qr" | "email";

const QRLoginPage = () => {
  const navigate = useNavigate();
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("qr");

  // QR state
  const [qrStep, setQrStep] = useState<"qr" | "otp">("qr");
  const [qrValue, setQrValue] = useState("");
  const [isExpired, setIsExpired] = useState(false);
  const [timeLeft, setTimeLeft] = useState(120);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);

  // Email + password state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const generateQR = useCallback(() => {
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    setQrValue(otpCode);
    setIsExpired(false);
    setTimeLeft(120);
  }, []);

  useEffect(() => {
    generateQR();
  }, [generateQR]);

  useEffect(() => {
    if (loginMethod !== "qr" || qrStep !== "qr") return;
    if (timeLeft <= 0) { setIsExpired(true); return; }
    const timer = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(timer);
  }, [timeLeft, qrStep, loginMethod]);

  const handleQrScanned = () => {
    setQrStep("otp");
    setOtp(qrValue);
    setOtpError("");
  };

  const handleVerifyQrOtp = async () => {
    if (otp.length !== 6) { setOtpError("Please enter the 6-digit code"); return; }
    setIsVerifying(true);
    setOtpError("");

    if (otp === qrValue) {
      const demoUser = { id: "demo-1", name: "Demo User", email: "demo@dozipro.com", avatar: "" };
      useAuthStore.getState().setAuth("demo-token", demoUser);
      resetPusher();
      navigate("/");
      return;
    }

    try {
      const { token, user } = await verifyQrOtp(otp, qrValue);
      useAuthStore.getState().setAuth(token, user);
      resetPusher();
      navigate("/");
    } catch (err: any) {
      setOtpError(err.response?.data?.message || "Verification failed. Try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  // Email + password login
  const handleEmailLogin = async () => {
    setEmailError("");
    const trimmed = email.trim();
    if (!trimmed) { setEmailError("Please enter your email address"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { setEmailError("Please enter a valid email address"); return; }
    if (!password) { setEmailError("Please enter your password"); return; }

    setIsSubmitting(true);
    try {
      const { token, user } = await loginApi(trimmed, password);
      useAuthStore.getState().setAuth(token, user);
      resetPusher();
      navigate("/");
    } catch (err: any) {
      setEmailError(err.response?.data?.message || "Invalid email or password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  return (
    <div className="flex min-h-screen bg-background">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full animate-fade-in">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="h-16 w-16 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4 shadow-lg">
              <span className="text-primary-foreground font-display font-extrabold text-2xl">D</span>
            </div>
            <h1 className="text-3xl font-display font-bold text-foreground">Dozi Pro Web</h1>
            <p className="text-muted-foreground mt-2 text-sm">Sign in to continue to your workspace</p>
          </div>

          {/* Login method tabs */}
          <div className="flex bg-muted/50 rounded-xl p-1 mb-6">
            <button
              onClick={() => { setLoginMethod("qr"); setEmailError(""); }}
              className={cn(
                "flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2",
                loginMethod === "qr" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Smartphone className="h-4 w-4" />
              QR Code
            </button>
            <button
              onClick={() => { setLoginMethod("email"); setOtpError(""); }}
              className={cn(
                "flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2",
                loginMethod === "email" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Mail className="h-4 w-4" />
              Email
            </button>
          </div>

          {loginMethod === "qr" ? (
            <>
              {qrStep === "qr" ? (
                <>
                  <div className="bg-card rounded-2xl border border-border p-8 shadow-sm">
                    <div className="aspect-square max-w-[260px] mx-auto bg-white rounded-xl flex items-center justify-center mb-4 relative overflow-hidden p-4">
                      {isExpired ? (
                        <div className="flex flex-col items-center gap-3 text-center">
                          <p className="text-sm text-muted-foreground">QR code expired</p>
                          <button onClick={generateQR} className="flex items-center gap-2 text-sm font-medium text-primary hover:underline">
                            <RefreshCw className="h-4 w-4" /> Refresh
                          </button>
                        </div>
                      ) : qrValue ? (
                        <QRCodeSVG value={qrValue} size={220} level="M" bgColor="#ffffff" fgColor="#000000" />
                      ) : (
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                      )}
                    </div>
                    {!isExpired && (
                      <p className="text-xs text-center text-muted-foreground mb-6">
                        Expires in {minutes}:{seconds.toString().padStart(2, "0")}
                      </p>
                    )}
                    <div className="space-y-4">
                      <Step number={1} text="Open Dozi Pro on your phone" />
                      <Step number={2} text="Tap Menu → Linked Devices" />
                      <Step number={3} text="Point your phone at this screen" />
                    </div>
                  </div>
                  <button onClick={handleQrScanned} className="mt-4 w-full py-3 rounded-xl border border-border text-foreground font-semibold text-sm hover:bg-muted transition-colors">
                    Simulate QR Scanned (Demo)
                  </button>
                </>
              ) : (
                <OtpCard
                  title="Verification Code"
                  subtitle="A 6-digit code was sent to your linked device"
                  otp={otp}
                  setOtp={setOtp}
                  error={otpError}
                  setError={setOtpError}
                  onVerify={handleVerifyQrOtp}
                  isLoading={isVerifying}
                  onBack={() => { setQrStep("qr"); generateQR(); }}
                  backLabel="← Back to QR code"
                />
              )}
            </>
          ) : (
            /* Email + Password Login */
            <div className="bg-card rounded-2xl border border-border p-8 shadow-sm">
              <div className="flex items-center justify-center mb-6">
                <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
                  <Mail className="h-7 w-7 text-primary" />
                </div>
              </div>
              <h2 className="text-lg font-display font-bold text-foreground text-center mb-2">
                Sign In
              </h2>
              <p className="text-sm text-muted-foreground text-center mb-8">
                Enter your email and password
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <input
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setEmailError(""); }}
                      className={cn(
                        "w-full pl-10 pr-4 py-3 rounded-xl border bg-background text-foreground text-sm outline-none transition-all",
                        emailError
                          ? "border-destructive focus:ring-2 focus:ring-destructive/30"
                          : "border-input focus:ring-2 focus:ring-primary/30 focus:border-primary"
                      )}
                      onKeyDown={(e) => e.key === "Enter" && document.getElementById("password-input")?.focus()}
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <input
                      id="password-input"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setEmailError(""); }}
                      className={cn(
                        "w-full pl-10 pr-10 py-3 rounded-xl border bg-background text-foreground text-sm outline-none transition-all",
                        emailError
                          ? "border-destructive focus:ring-2 focus:ring-destructive/30"
                          : "border-input focus:ring-2 focus:ring-primary/30 focus:border-primary"
                      )}
                      onKeyDown={(e) => e.key === "Enter" && handleEmailLogin()}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {emailError && <p className="text-xs text-destructive text-center">{emailError}</p>}

                <button
                  onClick={handleEmailLogin}
                  disabled={isSubmitting || !email.trim() || !password}
                  className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</>
                  ) : (
                    "Sign In"
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Features */}
          <div className="flex items-center justify-center gap-6 mt-8 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-primary" />
              <span>End-to-end encrypted</span>
            </div>
            <div className="flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5 text-primary" />
              <span>Real-time sync</span>
            </div>
          </div>

          {/* Skip for demo */}
          <button
            onClick={() => navigate("/")}
            className="mt-4 w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
          >
            Enter Dozi Pro (Demo)
          </button>
        </div>
      </div>

      {/* Right side illustration */}
      <div className="hidden lg:flex flex-1 bg-primary/5 items-center justify-center p-12">
        <div className="max-w-sm text-center animate-fade-in">
          <Smartphone className="h-48 w-48 text-primary/20 mx-auto mb-8" />
          <h2 className="text-xl font-display font-bold text-foreground mb-3">Stay connected everywhere</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Your messages sync in real time across all your devices. Start a conversation on your phone, continue on the web — seamlessly.
          </p>
        </div>
      </div>
    </div>
  );
};

/* ─── Reusable OTP card ─── */
function OtpCard({
  title, subtitle, otp, setOtp, error, setError, onVerify, isLoading, onBack, backLabel,
}: {
  title: string; subtitle: string; otp: string; setOtp: (v: string) => void;
  error: string; setError: (v: string) => void; onVerify: () => void;
  isLoading: boolean; onBack: () => void; backLabel: string;
}) {
  return (
    <div className="bg-card rounded-2xl border border-border p-8 shadow-sm">
      <div className="flex items-center justify-center mb-6">
        <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
          <Shield className="h-7 w-7 text-primary" />
        </div>
      </div>
      <h2 className="text-lg font-display font-bold text-foreground text-center mb-2">{title}</h2>
      <p className="text-sm text-muted-foreground text-center mb-8">{subtitle}</p>

      <div className="flex justify-center gap-2 mb-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <input
            key={i}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={otp[i] || ""}
            className={cn(
              "h-12 w-12 rounded-lg border text-center text-lg font-bold bg-background text-foreground outline-none transition-all",
              error
                ? "border-destructive focus:ring-2 focus:ring-destructive/30"
                : "border-input focus:ring-2 focus:ring-primary/30 focus:border-primary"
            )}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, "");
              if (!val && e.target.value) return;
              const newOtp = otp.split("");
              newOtp[i] = val;
              setOtp(newOtp.join("").slice(0, 6));
              setError("");
              if (val && i < 5) {
                const next = e.target.parentElement?.children[i + 1] as HTMLInputElement;
                next?.focus();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !otp[i] && i > 0) {
                const prev = (e.target as HTMLElement).parentElement?.children[i - 1] as HTMLInputElement;
                prev?.focus();
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
              setOtp(pasted);
              setError("");
              const target = (e.target as HTMLElement).parentElement?.children[Math.min(pasted.length, 5)] as HTMLInputElement;
              target?.focus();
            }}
            autoFocus={i === 0}
          />
        ))}
      </div>

      {error && <p className="text-xs text-destructive text-center mb-4">{error}</p>}

      <button
        onClick={onVerify}
        disabled={isLoading || otp.length < 6}
        className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" /> Verifying…</> : "Verify & Log In"}
      </button>

      <button onClick={onBack} className="mt-4 w-full text-sm text-muted-foreground hover:text-foreground transition-colors">
        {backLabel}
      </button>
    </div>
  );
}

function Step({ number, text }: { number: number; text: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="h-6 w-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center flex-shrink-0">
        {number}
      </span>
      <span className="text-sm text-foreground">{text}</span>
    </div>
  );
}

export default QRLoginPage;
