import { AlertCircle, LoaderCircle, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useBlocker, useNavigate } from "react-router-dom";
import { ApiProblem, newRequestKey } from "../api";
import { parseQuantity } from "../format";
import { useAppState } from "../state";

export type Values = Record<string, string>;
type Errors = Record<string, string>;
type Option = { value: string; label: string };
export type FieldSpec = {
  name: string;
  label: string;
  required?: boolean;
  hint?: string;
  kind?: "text" | "date" | "quantity" | "select" | "textarea";
  unit?: string;
  options?: Option[];
  min?: string;
  max?: string;
  minLength?: number;
  maxLength?: number;
  placeholder?: string;
  wide?: boolean;
};
export const choices = (items: Record<string, string>) =>
  Object.entries(items).map(([value, label]) => ({ value, label }));
export const options = (items: { id: number; label: string }[]) =>
  items.map(({ id, label }) => ({ value: String(id), label }));
export const notes: FieldSpec = {
  name: "catatan",
  label: "Catatan",
  kind: "textarea",
  maxLength: 500,
  wide: true,
};

function Dialog({
  title,
  description,
  children,
  onClose,
  closeDisabled,
  className = "",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog?.showModal();
    titleRef.current?.focus();
    return () => {
      dialog?.close();
      requestAnimationFrame(() => {
        if (previous instanceof HTMLElement && previous !== document.body) {
          if (previous.isConnected) previous.focus({ preventScroll: true });
          return;
        }
        if (!document.querySelector("dialog[open]")) {
          document
            .querySelector<HTMLElement>("main h1")
            ?.focus({ preventScroll: true });
        }
      });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        // Let the browser finish handling Escape before opening a confirmation.
        if (!closeDisabled) requestAnimationFrame(onClose);
      }}
    >
      <header className="dialog-heading">
        <div>
          <h2 id={`${id}-title`} ref={titleRef} tabIndex={-1}>
            {title}
          </h2>
          {description && <p id={`${id}-description`}>{description}</p>}
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Tutup dialog"
          onClick={onClose}
          disabled={closeDisabled}
        >
          <X size={22} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function ConfirmationDialog({
  keep,
  discard,
}: {
  keep: () => void;
  discard: () => void;
}) {
  return (
    <Dialog
      title="Tinggalkan isian?"
      description="Perubahan yang belum tersimpan akan hilang."
      onClose={keep}
      className="confirm-dialog"
    >
      <div className="form-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={keep}
        >
          Lanjutkan mengisi
        </button>
        <button
          type="button"
          className="button button-danger"
          onClick={discard}
        >
          Buang isian
        </button>
      </div>
    </Dialog>
  );
}

function DateField(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type="date" {...props} />;
}

function NumericInputWithUnit({
  unit,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { unit?: string }) {
  return (
    <div className="numeric-input">
      <input type="text" inputMode="decimal" {...props} />
      {unit && (
        <span className="unit" aria-hidden="true">
          {unit}
        </span>
      )}
    </div>
  );
}

function FormField({
  spec,
  value,
  error,
  update,
}: {
  spec: FieldSpec;
  value: string;
  error?: string;
  update: (value: string) => void;
}) {
  const id = useId();
  const hint = [spec.hint, spec.unit ? `Satuan ${spec.unit}.` : null]
    .filter(Boolean)
    .join(" ");
  const common = {
    id,
    name: spec.name,
    value,
    required: spec.required,
    "aria-invalid": error ? true : undefined,
    "aria-describedby":
      [hint && `${id}-hint`, error && `${id}-error`]
        .filter(Boolean)
        .join(" ") || undefined,
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => update(event.target.value),
  };
  let control: ReactNode;
  switch (spec.kind) {
    case "select":
      control = (
        <select {...common}>
          <option value="">Pilih {spec.label.toLowerCase()}</option>
          {spec.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
      break;
    case "textarea":
      control = (
        <textarea
          className="resize-none"
          {...common}
          rows={3}
          maxLength={spec.maxLength}
          placeholder={spec.placeholder}
        />
      );
      break;
    case "date":
      control = <DateField {...common} min={spec.min} max={spec.max} />;
      break;
    case "quantity":
      control = (
        <NumericInputWithUnit
          {...common}
          unit={spec.unit}
          placeholder={spec.placeholder ?? "Contoh 12,5"}
          maxLength={13}
        />
      );
      break;
    default:
      control = (
        <input
          type="text"
          {...common}
          maxLength={spec.maxLength}
          placeholder={spec.placeholder}
        />
      );
  }
  return (
    <div className={`form-field ${spec.wide ? "field-wide" : ""}`}>
      <label htmlFor={id}>
        {spec.label}
        {!spec.required && <span> (opsional)</span>}
      </label>
      {control}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

function validate(fields: FieldSpec[], values: Values): Errors {
  const errors: Errors = {};
  for (const field of fields) {
    const value = values[field.name]?.trim() ?? "";
    if (!value) {
      if (field.required)
        errors[field.name] = `Isi ${field.label.toLowerCase()}.`;
    } else if (
      field.kind === "select" &&
      !field.options?.some((option) => option.value === value)
    ) {
      errors[field.name] = "Pilih salah satu pilihan yang tersedia.";
    } else if (field.kind === "quantity" && parseQuantity(value) === null) {
      errors[field.name] =
        "Masukkan jumlah di atas 0, dengan maksimal dua angka di belakang koma.";
    } else if (
      field.kind === "date" &&
      ((field.min && value < field.min) || (field.max && value > field.max))
    ) {
      errors[field.name] =
        field.max && value > field.max
          ? "Tanggal tidak boleh setelah hari ini."
          : "Pilih tanggal pada atau setelah catatan asal.";
    } else if (field.minLength && value.length < field.minLength) {
      errors[field.name] = `Masukkan setidaknya ${field.minLength} karakter.`;
    }
  }
  return errors;
}

type WorkFormProps = {
  title: string;
  description?: string;
  cancelTo: string;
  submitLabel: string;
  success: string;
  fields: FieldSpec[] | ((values: Values) => FieldSpec[]);
  initial?: Values;
  submit: (
    values: Values,
    key: string,
  ) => Promise<string | { success: string } | void>;
  warning?: string;
  onConflict?: (values: Values) => Promise<Values | void>;
  submissionScope?: string;
};

export function WorkForm({
  title,
  description,
  cancelTo,
  submitLabel,
  success,
  fields,
  initial,
  submit,
  warning,
  onConflict,
  submissionScope,
}: WorkFormProps) {
  const [values, setValues] = useState<Values>(() => initial ?? {});
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<ApiProblem>();
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const allowed = useRef(false);
  const inFlight = useRef(false);
  const receipts = useRef(
    new Map<string, { key: string; submit: WorkFormProps["submit"] }>(),
  );
  const formRef = useRef<HTMLFormElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const navigate = useNavigate();
  const { refresh, online } = useAppState();
  const blocker = useBlocker(
    () => !allowed.current && (dirty || inFlight.current),
  );
  const displayFields = typeof fields === "function" ? fields(values) : fields;

  useEffect(() => {
    if (!dirty && !busy) return;
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty, busy]);

  function report(fieldErrors: Errors, error: ApiProblem) {
    setErrors(fieldErrors);
    setProblem(error);
    requestAnimationFrame(() => {
      const first = formRef.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"]',
      );
      if (first) first.focus();
      else summaryRef.current?.focus();
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const fieldErrors = validate(displayFields, values);
    if (Object.keys(fieldErrors).length) {
      report(
        fieldErrors,
        new ApiProblem(
          "Periksa kembali isian yang ditandai.",
          "VALIDATION_ERROR",
        ),
      );
      return;
    }
    if (!online) {
      report(
        {},
        new ApiProblem(
          "Sambungkan kembali ke jaringan, lalu coba simpan.",
          "NETWORK",
        ),
      );
      return;
    }
    const data = Object.fromEntries(
      displayFields.map(({ name }) => [name, values[name]?.trim() ?? ""]),
    );
    const serialized = JSON.stringify([submissionScope, data]);
    const receipt = receipts.current.get(serialized) ?? {
      key: newRequestKey(),
      submit,
    };
    receipts.current.set(serialized, receipt);
    inFlight.current = true;
    setBusy(true);
    setProblem(undefined);
    setErrors({});
    try {
      const result = await receipt.submit(data, receipt.key);
      allowed.current = true;
      refresh(typeof result === "object" ? result.success : success);
      void navigate(typeof result === "string" ? result : cancelTo, {
        replace: true,
      });
    } catch (error) {
      const failure =
        error instanceof ApiProblem
          ? error
          : new ApiProblem(
              "Catatan belum dapat disimpan. Coba lagi.",
              "SERVER",
            );
      setUncertain(
        failure.code === "NETWORK" ||
          failure.status >= 500 ||
          failure.code === "SERVER",
      );
      report(failure.fields, failure);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function resolveConflict() {
    if (!onConflict || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const nextValues = await onConflict(values);
      if (nextValues) setValues(nextValues);
      setProblem(undefined);
    } catch {
      report(
        {},
        new ApiProblem(
          "Data terbaru belum dapat dimuat. Coba lagi saat jaringan tersedia.",
          "VERSION_CONFLICT",
        ),
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (!inFlight.current) void navigate(cancelTo, { replace: true });
  }

  return (
    <>
      <Dialog
        title={title}
        description={description}
        onClose={close}
        closeDisabled={busy}
      >
        <form
          ref={formRef}
          className="work-form"
          noValidate
          onSubmit={(event) => void save(event)}
        >
          {warning && (
            <p className="form-warning">
              <AlertCircle size={19} aria-hidden="true" />
              {warning}
            </p>
          )}
          {problem && (
            <div className="form-problem">
              <p ref={summaryRef} role="alert" tabIndex={-1}>
                {problem.message}
              </p>
              {problem.code === "VERSION_CONFLICT" && onConflict && (
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={busy}
                  onClick={() => void resolveConflict()}
                >
                  Muat data terbaru
                </button>
              )}
            </div>
          )}
          {uncertain && (
            <p className="form-warning">
              Penyimpanan belum dapat dipastikan. Coba simpan lagi dengan isian
              yang sama.
            </p>
          )}
          <fieldset disabled={busy || uncertain} className="form-grid">
            <legend className="sr-only">{title}</legend>
            {displayFields.map((spec) => (
              <FormField
                key={spec.name}
                spec={spec}
                value={values[spec.name] ?? ""}
                error={errors[spec.name]}
                update={(value) => {
                  setValues((existing) => ({
                    ...existing,
                    [spec.name]: value,
                  }));
                  setDirty(true);
                  if (errors[spec.name])
                    setErrors((existing) => ({ ...existing, [spec.name]: "" }));
                }}
              />
            ))}
          </fieldset>
          <div className="form-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={close}
              disabled={busy}
            >
              Kembali
            </button>
            <button
              type="submit"
              className="button button-primary save-button"
              disabled={busy}
              aria-busy={busy}
            >
              <span className={busy ? "save-label-hidden" : ""}>
                {submitLabel}
              </span>
              {busy && (
                <span className="save-spinner">
                  <LoaderCircle size={18} className="spin" aria-hidden="true" />
                  <span className="sr-only">Menyimpan…</span>
                </span>
              )}
            </button>
          </div>
        </form>
      </Dialog>
      {blocker.state === "blocked" && !busy && (
        <ConfirmationDialog
          keep={() => blocker.reset()}
          discard={() => blocker.proceed()}
        />
      )}
    </>
  );
}
