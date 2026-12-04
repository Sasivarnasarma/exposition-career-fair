"use client";
import { queueRegistrationCelebration } from "./celebration";
import { PreRegistrationNotice } from "./pre-registration-notice";
import { Collaboration } from "@/components/landing/collaboration";
import { saveDraft } from "./draft-storage";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { FormProvider, useForm, type FieldPath } from "react-hook-form";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Turnstile } from "@/components/security/turnstile";
import { RegistrationSlideshow } from "./slideshow";
import { RegistrationFieldsSkeleton } from "./loading-skeleton";
import { registrationDataSchema } from "@/shared/registration-data";
import {
  draftPayload,
  emptyDraft,
  hasRegistrationInput,
  readDraft,
  sections,
  steps,
  type RegistrationDraft,
  type RegistrationOptions,
} from "@/shared/registration-form";
import {
  PersonalStep,
  AcademicStep,
  PreferencesStep,
  ReviewStep,
} from "./steps";

const registrationFieldLabels: Record<string, string> = {
  "personal.fullName": "Full name",
  "personal.email": "Email address",
  "personal.phone": "Contact number",
  "personal.districtId": "District",
  "personal.linkedInUrl": "LinkedIn",
  "personal.portfolioUrl": "Portfolio",
  "academic.institutionName": "University or institution",
  "academic.facultyName": "Faculty",
  "academic.degreeName": "Degree",
  "academic.specialization": "Specialization",
  "academic.academicYearId": "Academic year",
  "academic.graduationYear": "Graduation year",
  "academic.gpa": "GPA",
  "preferences.positionIds": "Career positions",
  "preferences.firstPreferencePositionId": "First preference",
  "preferences.otherPosition": "Other career position",
  "preferences.opportunityIds": "Opportunity types",
  "additional.referralSourceId": "How you heard about us",
  "additional.referralOther": "Other referral source",
  "additional.accurate": "Accuracy confirmation",
  "additional.privacyAgreed": "Privacy agreement",
};

export function RegistrationForm({
  options,
}: {
  options: RegistrationOptions;
}) {
  const router = useRouter();
  const methods = useForm<RegistrationDraft>({
    defaultValues: emptyDraft(options.privacyVersion),
    shouldUnregister: false,
  });
  const { getValues, subscribe, reset, clearErrors, setError } = methods;
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState<ReturnType<typeof readDraft>>(null);
  const [storageFailed, setStorageFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const completed = useRef(false);
  const attempt = useRef<{ key: string; payload: string } | undefined>(
    undefined,
  );
  const [token, setToken] = useState("");
  const onToken = useCallback((value: string) => setToken(value), []);
  const [challenge, setChallenge] = useState(0);
  const [message, setMessage] = useState("");
  const [validationIssues, setValidationIssues] = useState<
    { field: string; message: string }[]
  >([]);
  const errorSummary = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<{ path: string; step: number } | null>(null);
  const status = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const storageKey = `exposition-registration:${options.eventId}`;
  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      try {
        const saved = readDraft(
          sessionStorage.getItem(storageKey),
          options.eventId,
          options.privacyVersion,
        );
        if (alive) setRecovery(saved);
      } catch {
        if (alive) setStorageFailed(true);
      }
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [storageKey, options.eventId, options.privacyVersion]);
  useEffect(() => {
    if (!ready || recovery) return;
    function save() {
      if (completed.current) return;
      try {
        saveDraft(
          storageKey,
          options.eventId,
          step,
          getValues(),
          attempt.current,
        );
      } catch {
        setStorageFailed(true);
      }
    }
    save();
    const unsubscribe = subscribe({
      formState: { values: true },
      callback: save,
    });
    const hasData = () =>
      !completed.current && hasRegistrationInput(getValues());
    function beforeUnload(event: BeforeUnloadEvent) {
      if (hasData()) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    function navigate(event: MouseEvent) {
      const anchor =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (
        !anchor ||
        anchor.target === "_blank" ||
        !hasData() ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const target = new URL(anchor.href);
      if (
        target.pathname === location.pathname &&
        target.origin === location.origin
      )
        return;
      if (
        !window.confirm(
          "Leave this form? Your draft stays in this tab unless you clear it.",
        )
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", navigate, true);
    return () => {
      unsubscribe();
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", navigate, true);
    };
  }, [
    ready,
    recovery,
    storageKey,
    getValues,
    subscribe,
    options.eventId,
    step,
  ]);
  function go(next: number) {
    setStep(next);
    setMessage("");
    setValidationIssues([]);
    setToken("");
    setChallenge((value) => value + 1);
    pendingFocus.current = { path: "heading", step: next };
  }
  function finishStepTransition() {
    if (!pendingFocus.current) return;
    if (heading.current?.textContent !== steps[pendingFocus.current.step])
      return;
    const target =
      pendingFocus.current.path === "heading"
        ? heading.current
        : pendingFocus.current.path === "summary"
          ? errorSummary.current
          : document.getElementById(`field-${pendingFocus.current.path}`);
    if (!target) return;
    target.focus();
    target.scrollIntoView({
      behavior: reduced ? "instant" : "smooth",
      block: "start",
    });
    pendingFocus.current = null;
  }

  function focusError(path: string) {
    pendingFocus.current = {
      path,
      step: Math.max(
        0,
        sections.findIndex((section) => path.startsWith(section)),
      ),
    };
    requestAnimationFrame(finishStepTransition);
  }
  function validate(currentOnly: boolean) {
    clearErrors();
    setValidationIssues([]);
    const payload = draftPayload(getValues());
    const section = sections[step];
    const result = currentOnly
      ? registrationDataSchema.shape[section].safeParse(payload[section])
      : registrationDataSchema.safeParse(payload);
    if (result.success) return result.data;
    const issues = result.error.issues.map((issue) => ({
      ...issue,
      field: [
        currentOnly ? section : "",
        ...issue.path.filter((part) => typeof part !== "number"),
      ]
        .filter(Boolean)
        .join("."),
    }));
    for (const issue of issues)
      setError(issue.field as FieldPath<RegistrationDraft>, {
        type: "validate",
        message: issue.message,
      });
    const first = issues[0].field;
    if (!currentOnly) {
      const targetStep = sections.findIndex((sectionName) =>
        first.startsWith(sectionName),
      );
      if (targetStep >= 0 && targetStep !== step) setStep(targetStep);
    }
    setValidationIssues(
      issues.filter(
        (issue, index) =>
          issues.findIndex((item) => item.field === issue.field) === index,
      ),
    );
    setMessage("");
    pendingFocus.current = {
      path: "summary",
      step: Math.max(
        0,
        sections.findIndex((name) => first.startsWith(name)),
      ),
    };
    requestAnimationFrame(finishStepTransition);
    return null;
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    if (step < 3) {
      if (validate(true)) go(step + 1);
      return;
    }
    if (!options.canSubmit) return;
    const data = validate(false);
    if (!data) return;
    if (!token) {
      setMessage("Please complete a new security check.");
      requestAnimationFrame(() => status.current?.focus());
      return;
    }
    const payload = JSON.stringify(data);
    if (!attempt.current || attempt.current.payload !== payload)
      attempt.current = { key: crypto.randomUUID(), payload };
    try {
      saveDraft(
        storageKey,
        options.eventId,
        step,
        getValues(),
        attempt.current,
      );
    } catch {
      setStorageFailed(true);
    }
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/registrations", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data,
          idempotencyKey: attempt.current.key,
          turnstileToken: token,
        }),
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const errors = result?.error?.fieldErrors;
        if (errors && typeof errors === "object") {
          const fields = Object.entries(errors).filter(
            ([name, value]) =>
              sections.some((section) => name.startsWith(`${section}.`)) &&
              typeof value === "string",
          );
          for (const [name, value] of fields)
            setError(name as FieldPath<RegistrationDraft>, {
              type: "server",
              message: String(value),
            });
          if (fields.length) {
            const index = sections.findIndex((section) =>
              fields[0][0].startsWith(section),
            );
            if (index >= 0) setStep(index);
            setValidationIssues(
              fields.map(([field, message]) => ({
                field,
                message: String(message),
              })),
            );
            pendingFocus.current = {
              path: "summary",
              step: Math.max(0, index),
            };
          }
        }
        setMessage(
          typeof result?.error?.message === "string"
            ? result.error.message
            : "We could not submit your registration. Please try again.",
        );
        requestAnimationFrame(() => {
          if (pendingFocus.current?.path === "summary") finishStepTransition();
          else status.current?.focus();
        });
        return;
      }
      if (
        !result ||
        typeof result.reference !== "string" ||
        result.next !== "/registration/success"
      )
        throw new Error("Invalid receipt");
      completed.current = true;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* Receipt remains available even if storage is restricted. */
      }
      queueRegistrationCelebration();
      router.replace("/registration/success");
      router.refresh();
    } catch {
      setMessage(
        "We could not confirm submission. Your information is still here. Complete a fresh security check and retry; the same request will not be saved twice.",
      );
      requestAnimationFrame(() => status.current?.focus());
    } finally {
      pending.current = false;
      setBusy(false);
      setToken("");
      setChallenge((value) => value + 1);
    }
  }
  function fresh() {
    attempt.current = undefined;
    reset(emptyDraft(options.privacyVersion));
    setRecovery(null);
    setValidationIssues([]);
    setStep(0);
    setMessage("");
    setToken("");
    setChallenge((value) => value + 1);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      setStorageFailed(true);
    }
  }
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="site-container py-12 sm:py-20"
    >
      <PreRegistrationNotice />
      <div className="mb-10 grid items-center gap-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-10">
        <div className="max-w-2xl">
          <p className="eyebrow">Exposition Industrial Week {options.year}</p>
          <h1
            id="registration-introduction"
            tabIndex={-1}
            className="mt-3 font-display text-4xl leading-tight outline-none sm:text-5xl"
          >
            Register for industry interviews.
          </h1>
          <p className="mt-5 text-sm leading-7 text-muted-foreground sm:text-base">
            Join the interview programme at Industrial Week {options.year}. Tell
            us about yourself and the opportunities you&apos;re looking for in
            four steps.
          </p>
        </div>
        <Collaboration compact />
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[260px_minmax(0,1fr)] xl:gap-12">
        <aside className="space-y-7 lg:sticky lg:top-8">
          <nav aria-label="Registration progress">
            <ol className="grid grid-cols-4 gap-2 lg:grid-cols-1 lg:gap-5">
              {steps.map((label, index) => (
                <li key={label}>
                  <button
                    type="button"
                    onClick={() => go(index)}
                    disabled={index >= step || busy || !!recovery || !ready}
                    aria-current={index === step ? "step" : undefined}
                    aria-label={`Step ${index + 1}: ${label}${index < step ? ", complete" : ""}`}
                    className="flex h-full w-full flex-col items-center gap-2 rounded-xl py-2 text-center disabled:cursor-default lg:flex-row lg:gap-4 lg:text-left"
                  >
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-colors ${index === step ? "border-primary bg-primary text-primary-foreground shadow-[0_0_24px_#b8894f30]" : index < step ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                    >
                      {index < step ? (
                        <Check aria-hidden className="size-4" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span
                      className={`min-w-0 text-xs leading-5 lg:text-sm ${index === step ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                    >
                      <span className="sm:hidden">
                        {["Personal", "Academic", "Careers", "Review"][index]}
                      </span>
                      <span className="hidden sm:inline">{label}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <RegistrationSlideshow />
        </aside>
        <Card className="min-w-0 p-5 sm:p-8 lg:p-10">
          <div className="mb-7 flex items-center justify-between gap-4">
            <p className="text-sm font-medium whitespace-nowrap text-primary">
              Step {step + 1} of 4
            </p>
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck aria-hidden className="size-4 text-primary" />
              Registration
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Registration progress"
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={step + 1}
            aria-valuetext={`Step ${step + 1} of 4: ${steps[step]}`}
            className="mb-8 h-1 overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full origin-left rounded-full bg-primary transition-transform duration-300 motion-reduce:transition-none"
              style={{ transform: `scaleX(${(step + 1) / 4})` }}
            />
          </div>
          {!ready ? (
            <RegistrationFieldsSkeleton />
          ) : recovery ? (
            <div className="py-8">
              <h2 className="text-2xl font-semibold">
                Pick up where you left off.
              </h2>
              <p className="mt-4 mb-6 text-sm leading-7 text-muted-foreground">
                A saved draft is available in this tab. You&apos;ll review the
                accuracy confirmation and privacy agreement again before
                submitting.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => {
                    reset(recovery.values);
                    attempt.current = recovery.attempt;
                    setStep(recovery.step);
                    setRecovery(null);
                  }}
                >
                  Restore draft
                </Button>
                <Button variant="outline" onClick={fresh}>
                  Start fresh
                </Button>
              </div>
            </div>
          ) : (
            <FormProvider {...methods}>
              <form noValidate onSubmit={submit} aria-busy={busy}>
                {validationIssues.length > 0 && (
                  <div
                    ref={errorSummary}
                    tabIndex={-1}
                    role="alert"
                    aria-labelledby="registration-error-title"
                    className="mb-8 scroll-mt-8 rounded-xl border border-destructive/40 bg-destructive/5 p-5 focus-visible:outline-destructive"
                  >
                    <h3
                      id="registration-error-title"
                      className="flex items-start gap-3 text-base font-semibold"
                    >
                      <AlertCircle
                        aria-hidden
                        className="mt-0.5 size-5 shrink-0 text-destructive"
                      />
                      Check your details before continuing
                    </h3>
                    <ul className="mt-3 space-y-1">
                      {validationIssues.map((issue) => (
                        <li key={issue.field}>
                          <a
                            href={`#field-${issue.field}`}
                            className="inline-flex min-h-11 items-center rounded-md py-2 text-sm leading-6 underline decoration-destructive/50 underline-offset-4 hover:text-primary"
                            onClick={(event) => {
                              event.preventDefault();
                              const targetStep = sections.findIndex((section) =>
                                issue.field.startsWith(`${section}.`),
                              );
                              if (targetStep >= 0) setStep(targetStep);
                              focusError(issue.field);
                            }}
                          >
                            {registrationFieldLabels[issue.field] ||
                              "Registration details"}
                            : {issue.message}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <fieldset disabled={busy} className="min-w-0">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.section
                      key={step}
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -8 }}
                      transition={{ duration: reduced ? 0 : 0.18 }}
                      onAnimationComplete={finishStepTransition}
                      aria-labelledby="registration-step-title"
                    >
                      <h2
                        ref={heading}
                        id="registration-step-title"
                        tabIndex={-1}
                        className="mb-2 scroll-mt-8 text-2xl font-semibold tracking-tight outline-none sm:text-3xl"
                      >
                        {steps[step]}
                      </h2>
                      <p className="mb-8 text-sm leading-7 text-muted-foreground">
                        {
                          [
                            "Start with the best way for the organisers to reach you.",
                            "Your institution and programme do not need to be listed to register.",
                            "Choose the paths that match your interests and ambitions.",
                            "Take a moment to check your details before sending them.",
                          ][step]
                        }
                      </p>
                      {step === 0 ? (
                        <PersonalStep options={options} />
                      ) : step === 1 ? (
                        <AcademicStep options={options} />
                      ) : step === 2 ? (
                        <PreferencesStep options={options} />
                      ) : (
                        <ReviewStep options={options} onEdit={go} />
                      )}
                    </motion.section>
                  </AnimatePresence>
                </fieldset>
                {message && (
                  <div
                    ref={status}
                    tabIndex={-1}
                    role="alert"
                    className="mt-7 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm leading-7 outline-none"
                  >
                    {message}
                  </div>
                )}
                {step === 3 && options.canSubmit && (
                  <div className="mt-7">
                    <Turnstile
                      key={challenge}
                      action="registration"
                      onToken={onToken}
                    />
                  </div>
                )}
                <div className="mt-9 flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <Button
                    variant="ghost"
                    disabled={busy || step === 0}
                    onClick={() => go(step - 1)}
                  >
                    <ArrowLeft aria-hidden />
                    Back
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      busy || (step === 3 && (!options.canSubmit || !token))
                    }
                    aria-busy={busy}
                  >
                    {busy ? (
                      <LoaderCircle
                        aria-hidden
                        className="motion-safe:animate-spin"
                      />
                    ) : null}
                    {step < 3
                      ? "Continue"
                      : busy
                        ? "Submitting..."
                        : "Submit pre-registration"}
                    {step < 3 && <ArrowRight aria-hidden />}
                  </Button>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs leading-6 text-muted-foreground">
                  <p>
                    {storageFailed
                      ? "Draft recovery is unavailable in this browser. Keep this tab open."
                      : "Your draft stays in this tab. Clear it on a shared device."}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm("Clear this draft and start again?"))
                        fresh();
                    }}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 hover:text-primary"
                  >
                    <RotateCcw aria-hidden className="size-3" />
                    Clear draft
                  </button>
                </div>
              </form>
            </FormProvider>
          )}
        </Card>
      </div>
    </main>
  );
}
