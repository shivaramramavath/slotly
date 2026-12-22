'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  normalizePhoneNumber,
  suggestShortCode,
  WizardStep1SubmitSchema,
  type InstitutionType,
  type WizardStep1Submit,
} from '@slotly/contracts';
import { AlertCircle, Info, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useDebounce } from 'use-debounce';
import { Button } from '@/components/ui/button';
import { FormField, inputClassName, textareaClassName } from '@/components/ui/form-field';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { checkShortCodeAvailability } from '../api/wizard.api';
import {
  COUNTRY_DIAL_OPTIONS,
  defaultDialCodeForTimezone,
  splitPhoneWithDialCode,
} from '../model/wizard-helpers';
import { InstitutionTypeSelector } from './institution-type-selector';

export interface WizardStep1FormProps {
  initialValues: WizardStep1Submit;
  timezone?: string;
  expectedVersion?: number;
  onDraftChange: (values: Partial<WizardStep1Submit>) => void;
  onTypePreviewChange: (type: InstitutionType) => void;
  onSubmitStep1: (values: WizardStep1Submit) => Promise<void>;
  onSaveAndFinishLater: (values: Partial<WizardStep1Submit>) => Promise<void>;
}

export function WizardStep1Form({
  initialValues,
  timezone,
  expectedVersion,
  onDraftChange,
  onTypePreviewChange,
  onSubmitStep1,
  onSaveAndFinishLater,
}: WizardStep1FormProps) {
  const defaultDial = defaultDialCodeForTimezone(timezone);
  const initialSplit = splitPhoneWithDialCode(initialValues.contactPhone, defaultDial);

  const [dialCode, setDialCode] = React.useState(initialSplit.dialCode);
  const [localPhone, setLocalPhone] = React.useState(initialSplit.localNumber);
  const [shortCodeEdited, setShortCodeEdited] = React.useState(Boolean(initialValues.shortCode));
  const [shortCodeCheck, setShortCodeCheck] = React.useState<{
    status: 'idle' | 'checking' | 'available' | 'taken';
    code: string;
  }>({ status: 'idle', code: '' });
  const [submitBanner, setSubmitBanner] = React.useState<string | null>(null);
  const [savingLater, setSavingLater] = React.useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    setError,
    setFocus,
    formState: { errors, isSubmitting, touchedFields },
  } = useForm<WizardStep1Submit>({
    resolver: zodResolver(WizardStep1SubmitSchema),
    mode: 'onBlur',
    defaultValues: {
      ...initialValues,
      contactPhone: normalizePhoneNumber(
        initialValues.contactPhone || '',
        defaultDial,
      ),
      expectedVersion,
    },
  });

  const watchedName = watch('name');
  const watchedShortCode = watch('shortCode');
  const watchedType = watch('type');
  const [debouncedShortCode] = useDebounce(watchedShortCode ?? '', 350);

  // Auto-suggest short code from institution name until manually edited
  React.useEffect(() => {
    if (shortCodeEdited) return;
    const suggested = suggestShortCode(watchedName ?? '');
    if (suggested && suggested !== watchedShortCode) {
      setValue('shortCode', suggested, { shouldDirty: true });
    }
  }, [watchedName, shortCodeEdited, watchedShortCode, setValue]);

  // Live debounced short-code uniqueness check
  React.useEffect(() => {
    const clean = debouncedShortCode.trim().toUpperCase();
    if (clean.length < 2) {
      setShortCodeCheck({ status: 'idle', code: '' });
      return;
    }
    let cancelled = false;
    setShortCodeCheck({ status: 'checking', code: clean });
    checkShortCodeAvailability(clean)
      .then((res) => {
        if (cancelled) return;
        setShortCodeCheck({ status: res.available ? 'available' : 'taken', code: res.normalized });
      })
      .catch(() => {
        if (!cancelled) setShortCodeCheck({ status: 'idle', code: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedShortCode]);

  // Propagate changes to debounced autosave
  React.useEffect(() => {
    const subscription = watch((vals) => {
      onDraftChange(vals as Partial<WizardStep1Submit>);
    });
    return () => subscription.unsubscribe();
  }, [watch, onDraftChange]);

  function handlePhoneChange(nextLocal: string, nextDial = dialCode) {
    setLocalPhone(nextLocal);
    const combined = nextLocal.trim()
      ? normalizePhoneNumber(`${nextDial}${nextLocal}`, nextDial)
      : '';
    setValue('contactPhone', combined, { shouldDirty: true, shouldValidate: true });
  }

  async function handleValidSubmit(values: WizardStep1Submit) {
    setSubmitBanner(null);
    try {
      await onSubmitStep1({
        ...values,
        shortCode: values.shortCode.trim().toUpperCase(),
        contactPhone: normalizePhoneNumber(values.contactPhone, dialCode),
        expectedVersion,
      });
    } catch (err) {
      const fieldErrors = (err instanceof ApiClientError
        ? (err.details as { fieldErrors?: Record<string, string[]> } | undefined)?.fieldErrors
        : undefined);
      if (err instanceof ApiClientError && fieldErrors) {
        const entries = Object.entries(fieldErrors);
        for (const [field, messages] of entries) {
          if (messages?.[0]) {
            setError(field as keyof WizardStep1Submit, { message: messages[0] });
          }
        }
        if (entries[0]?.[0]) {
          setFocus(entries[0][0] as keyof WizardStep1Submit);
        }
        setSubmitBanner(err.message);
        return;
      }
      setSubmitBanner(err instanceof Error ? err.message : 'Unable to save Step 1.');
    }
  }

  function handleInvalidSubmit(fieldErrors: Record<string, { message?: string } | undefined>) {
    const keys = Object.keys(fieldErrors);
    if (keys.length > 0) {
      setFocus(keys[0] as keyof WizardStep1Submit);
      setSubmitBanner(
        `Please fix ${keys.length} ${keys.length === 1 ? 'field' : 'fields'} highlighted below before continuing.`,
      );
    }
  }

  async function handleSaveLaterClick() {
    setSavingLater(true);
    try {
      await onSaveAndFinishLater(getValues());
    } finally {
      setSavingLater(false);
    }
  }

  const shortCodeHint =
    shortCodeCheck.status === 'checking'
      ? 'Checking availability...'
      : shortCodeCheck.status === 'available'
        ? `${shortCodeCheck.code} is available · Used in file names and badges`
        : shortCodeCheck.status === 'taken'
          ? undefined
          : 'Used in exported file names and timetable badges (2–12 chars)';

  const shortCodeError =
    errors.shortCode?.message ??
    (shortCodeCheck.status === 'taken'
      ? `${shortCodeCheck.code} is already used by another institution`
      : undefined);

  return (
    <form
      onSubmit={(e) => void handleSubmit(handleValidSubmit, handleInvalidSubmit)(e)}
      noValidate
      className="space-y-6"
    >
      <div>
        <h1 className="text-2xl font-semibold text-zinc-100">Create your institution</h1>
        <p className="mt-1 text-sm text-zinc-300">
          These details identify your institution and appear on exported timetables.
        </p>
      </div>

      {submitBanner ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{submitBanner}</span>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          id="wiz-name"
          label="INSTITUTION NAME"
          required
          hint="Appears on exported PDFs, headers, and shared views"
          error={errors.name?.message}
          valid={Boolean(touchedFields.name && !errors.name && watchedName)}
          className="sm:col-span-2"
        >
          <input
            id="wiz-name"
            placeholder="e.g. Greenfield Institute of Technology"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'wiz-name-error' : 'wiz-name-hint'}
            className={cn(inputClassName, errors.name && 'border-red-500/60')}
            {...register('name')}
          />
        </FormField>

        <FormField
          id="wiz-code"
          label="SHORT CODE"
          required
          hint={shortCodeHint}
          error={shortCodeError}
          valid={shortCodeCheck.status === 'available' && !errors.shortCode}
        >
          <input
            id="wiz-code"
            placeholder="e.g. GIT"
            maxLength={12}
            aria-invalid={Boolean(shortCodeError)}
            aria-describedby={shortCodeError ? 'wiz-code-error' : 'wiz-code-hint'}
            className={cn(
              inputClassName,
              'font-mono uppercase',
              shortCodeError && 'border-red-500/60',
            )}
            {...register('shortCode', {
              onChange: (e) => {
                setShortCodeEdited(true);
                e.target.value = String(e.target.value).toUpperCase().replace(/[^A-Z0-9-]/g, '');
              },
            })}
          />
        </FormField>
      </div>

      <InstitutionTypeSelector
        value={watchedType}
        onChange={(nextType) => {
          setValue('type', nextType, { shouldDirty: true, shouldValidate: true });
          onTypePreviewChange(nextType);
        }}
      />

      <FormField
        id="wiz-addr"
        label="ADDRESS"
        required
        hint="Campus street address shown on official timetable exports"
        error={errors.address?.message}
      >
        <textarea
          id="wiz-addr"
          rows={2}
          placeholder="Street address, campus or locality"
          aria-invalid={Boolean(errors.address)}
          aria-describedby={errors.address ? 'wiz-addr-error' : 'wiz-addr-hint'}
          className={cn(textareaClassName, errors.address && 'border-red-500/60')}
          {...register('address')}
        />
      </FormField>

      <div className="grid gap-3 sm:grid-cols-4">
        <FormField id="wiz-city" label="CITY" optional error={errors.city?.message}>
          <input
            id="wiz-city"
            placeholder="City"
            className={inputClassName}
            {...register('city')}
          />
        </FormField>
        <FormField id="wiz-state" label="STATE" optional error={errors.state?.message}>
          <input
            id="wiz-state"
            placeholder="State / Region"
            className={inputClassName}
            {...register('state')}
          />
        </FormField>
        <FormField id="wiz-postal" label="POSTAL CODE" optional error={errors.postalCode?.message}>
          <input
            id="wiz-postal"
            placeholder="Postal code"
            className={inputClassName}
            {...register('postalCode')}
          />
        </FormField>
        <FormField id="wiz-country" label="COUNTRY" optional error={errors.country?.message}>
          <input
            id="wiz-country"
            placeholder="Country"
            className={inputClassName}
            {...register('country')}
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="wiz-email"
          label="CONTACT EMAIL"
          required
          hint="Used for official academic notices and invitation replies"
          error={errors.contactEmail?.message}
        >
          <input
            id="wiz-email"
            type="email"
            placeholder="office@institution.edu"
            aria-invalid={Boolean(errors.contactEmail)}
            aria-describedby={errors.contactEmail ? 'wiz-email-error' : 'wiz-email-hint'}
            className={cn(inputClassName, errors.contactEmail && 'border-red-500/60')}
            {...register('contactEmail')}
          />
        </FormField>

        <FormField
          id="wiz-phone"
          label="CONTACT PHONE"
          required
          hint="Stored in international format for administrative notices"
          error={errors.contactPhone?.message}
        >
          <div className="flex gap-2">
            <select
              aria-label="Country dial code"
              value={dialCode}
              onChange={(e) => {
                const nextDial = e.target.value;
                setDialCode(nextDial);
                handlePhoneChange(localPhone, nextDial);
              }}
              className="h-10 shrink-0 rounded-lg border border-white/15 bg-zinc-950/80 px-2.5 text-sm text-zinc-100 focus:border-yellow-400/70 focus:outline-none focus:ring-2 focus:ring-yellow-400/30"
            >
              {COUNTRY_DIAL_OPTIONS.map((c) => (
                <option key={c.code} value={c.dial}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              id="wiz-phone"
              type="tel"
              value={localPhone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              onBlur={() => {
                const normalized = normalizePhoneNumber(getValues('contactPhone'), dialCode);
                setValue('contactPhone', normalized, { shouldValidate: true });
              }}
              placeholder="98765 43210"
              aria-invalid={Boolean(errors.contactPhone)}
              aria-describedby={errors.contactPhone ? 'wiz-phone-error' : 'wiz-phone-hint'}
              className={cn(inputClassName, errors.contactPhone && 'border-red-500/60')}
            />
          </div>
        </FormField>
      </div>

      <FormField
        id="wiz-web"
        label="WEBSITE"
        optional
        hint="Include https:// if your institution has a public portal"
        error={errors.website?.message}
      >
        <input
          id="wiz-web"
          type="url"
          placeholder="https://institution.edu"
          aria-invalid={Boolean(errors.website)}
          aria-describedby={errors.website ? 'wiz-web-error' : 'wiz-web-hint'}
          className={cn(inputClassName, errors.website && 'border-red-500/60')}
          {...register('website')}
        />
      </FormField>

      <div className="space-y-1.5 rounded-xl border border-white/10 bg-zinc-950/60 p-3.5 text-xs text-zinc-300">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slotly-yellow" aria-hidden="true" />
          <span>
            You will become the Designer of this institution and manage its academic setup,
            resources and timetables.
          </span>
        </p>
        <p className="pl-5 text-zinc-400">
          Timetable defaults (working days, periods, breaks) are configured later in Institution
          Structure.
        </p>
      </div>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-slotly-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-t-0 sm:bg-transparent sm:px-0 sm:py-0">
        <Button
          type="button"
          variant="ghost"
          disabled={isSubmitting || savingLater}
          onClick={() => void handleSaveLaterClick()}
        >
          {savingLater ? 'Saving...' : 'Save and finish later'}
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting || savingLater || shortCodeCheck.status === 'taken'}
        >
          {isSubmitting ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Saving...
            </span>
          ) : (
            'Continue'
          )}
        </Button>
      </div>
    </form>
  );
}
