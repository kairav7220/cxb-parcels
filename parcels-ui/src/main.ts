import './style.css';
import { ApiError, createParcel, listParcels, updateParcelStatus } from './api';
import type { Parcel, Status } from './types';

type Filter = 'All' | Status;

const STATUS_ORDER: Status[] = ['Received', 'InTransit', 'Delivered'];
const FILTER_ORDER: Filter[] = ['All', 'Received', 'InTransit', 'Delivered'];

const STATUS_META: Record<Status, { label: string; text: string; left: string }> = {
  Received: { label: 'Received', text: 'text-postal', left: 'border-l-postal' },
  InTransit: { label: 'In transit', text: 'text-ochre', left: 'border-l-ochre' },
  Delivered: { label: 'Delivered', text: 'text-forest', left: 'border-l-forest' },
};

interface State {
  parcels: Parcel[];
  query: string;
  filter: Filter;
  loading: boolean;
  error: string | null;
  pendingId: string | null;
  flashId: string | null;
  submitting: boolean;
}

const state: State = {
  parcels: [],
  query: '',
  filter: 'All',
  loading: true,
  error: null,
  pendingId: null,
  flashId: null,
  submitting: false,
};

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) {
    throw new Error(`Missing element #${id}`);
  }
  return node as T;
}

const manifestEl = byId<HTMLDivElement>('manifest');
const filtersEl = byId<HTMLDivElement>('filters');
const searchInput = byId<HTMLInputElement>('search');
const statTotal = byId<HTMLParagraphElement>('stat-total');
const statTransit = byId<HTMLParagraphElement>('stat-transit');
const statDelivered = byId<HTMLParagraphElement>('stat-delivered');
const statRevenue = byId<HTMLParagraphElement>('stat-revenue');
const apiDot = byId<HTMLSpanElement>('api-dot');
const apiLabel = byId<HTMLSpanElement>('api-label');
const todayEl = byId<HTMLParagraphElement>('today');
const form = byId<HTMLFormElement>('book-form');
const idInput = byId<HTMLInputElement>('new-id');
const senderInput = byId<HTMLInputElement>('new-sender');
const destinationInput = byId<HTMLInputElement>('new-destination');
const weightInput = byId<HTMLInputElement>('new-weight');
const estimateEl = byId<HTMLSpanElement>('estimate');
const formErrorEl = byId<HTMLParagraphElement>('form-error');
const submitBtn = byId<HTMLButtonElement>('submit-btn');
const submitLabel = byId<HTMLSpanElement>('submit-label');
const toastEl = byId<HTMLDivElement>('toast');

let firstListRender = true;
let toastTimer: number | undefined;

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function esc(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch] ?? ch);
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const weightFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function formatINR(value: number): string {
  return inr.format(value);
}

function formatWeight(value: number): string {
  return `${weightFormat.format(value)} kg`;
}

function barcodeMarkup(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let markup = '';
  for (let i = 0; i < 30; i++) {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    hash ^= hash >>> 13;
    const width = 1 + ((hash >>> 0) % 3);
    const gap = 1 + ((hash >>> 8) % 2);
    markup += `<span style="width:${width}px;margin-right:${gap}px"></span>`;
  }
  return markup;
}

function setApiStatus(status: 'checking' | 'online' | 'offline'): void {
  apiDot.classList.remove('bg-rule', 'bg-forest', 'bg-stamp');
  apiDot.classList.add(status === 'online' ? 'bg-forest' : status === 'offline' ? 'bg-stamp' : 'bg-rule');
  apiLabel.textContent = status === 'online' ? 'API online' : status === 'offline' ? 'API offline' : 'Checking API';
}

function toast(message: string, tone: 'success' | 'error' = 'success'): void {
  toastEl.textContent = message;
  toastEl.dataset.tone = tone;
  toastEl.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), 3400);
}

function renderStats(): void {
  if (state.loading) {
    statTotal.textContent = '—';
    statTransit.textContent = '—';
    statDelivered.textContent = '—';
    statRevenue.textContent = '—';
    return;
  }
  const total = state.parcels.length;
  const transit = state.parcels.filter((p) => p.status === 'InTransit').length;
  const delivered = state.parcels.filter((p) => p.status === 'Delivered').length;
  const revenue = state.parcels.reduce((sum, p) => sum + p.price_inr, 0);
  statTotal.textContent = String(total);
  statTransit.textContent = String(transit);
  statDelivered.textContent = String(delivered);
  statRevenue.textContent = formatINR(revenue);
}

function filterCount(filter: Filter): number {
  return filter === 'All' ? state.parcels.length : state.parcels.filter((p) => p.status === filter).length;
}

function renderFilters(): void {
  filtersEl.innerHTML = FILTER_ORDER.map((filter) => {
    const active = state.filter === filter;
    const label = filter === 'All' ? 'All' : STATUS_META[filter].label;
    const tone = active
      ? 'border-ink bg-ink text-paper'
      : 'border-rule bg-card text-ink-soft hover:border-ink hover:text-ink';
    return `<button type="button" data-filter="${filter}" aria-pressed="${active}" class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-postal ${tone}">
      ${esc(label)} <span class="tabular-nums opacity-70">${filterCount(filter)}</span>
    </button>`;
  }).join('');
}

function skeletonMarkup(): string {
  return `<p class="sr-only" role="status">Loading parcels…</p>
    ${[0, 1, 2]
      .map(
        () => `<div class="animate-pulse rounded-[4px] border border-rule border-l-4 border-l-rule bg-card px-5 py-4" aria-hidden="true">
          <div class="flex items-center justify-between gap-4">
            <div class="h-4 w-28 rounded-sm bg-rule/60"></div>
            <div class="h-6 w-24 rounded-sm bg-rule/60"></div>
          </div>
          <div class="mt-4 h-6 w-56 max-w-full rounded-sm bg-rule/60"></div>
          <div class="mt-2 h-3 w-36 rounded-sm bg-rule/50"></div>
        </div>`,
      )
      .join('')}`;
}

function errorMarkup(): string {
  return `<div class="rounded-[4px] border border-stamp/40 bg-card p-6">
    <p class="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-stamp">Connection lost</p>
    <p class="mt-1 font-display text-2xl font-semibold">The ledger didn't answer.</p>
    <p class="mt-1 text-sm text-ink-soft">${esc(state.error ?? 'Could not reach the parcels API.')}</p>
    <button type="button" data-action="retry" class="mt-4 inline-flex items-center gap-2 rounded-[3px] border border-ink px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-postal">Try again</button>
  </div>`;
}

function emptyMarkup(): string {
  return `<div class="rounded-[4px] border border-dashed border-rule px-5 py-10 text-center">
    <p class="font-display text-2xl font-semibold">The ledger is blank.</p>
    <p class="mt-1 text-sm text-ink-soft">Book the first parcel and it will show up here.</p>
  </div>`;
}

function noMatchesMarkup(): string {
  return `<div class="rounded-[4px] border border-dashed border-rule px-5 py-10 text-center">
    <p class="font-display text-2xl font-semibold">No matches.</p>
    <p class="mt-1 text-sm text-ink-soft">Nothing here fits that search. Try another ID, sender, or status.</p>
    <button type="button" data-action="clear" class="mt-4 inline-flex items-center rounded-[3px] border border-ink px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-postal">Clear search &amp; filters</button>
  </div>`;
}

function parcelRow(parcel: Parcel, index: number, animate: boolean): string {
  const meta = STATUS_META[parcel.status];
  const pop = state.flashId === parcel.id ? ' stamp-pop' : '';
  const enter = animate ? ' waybill-enter' : '';
  const options = STATUS_ORDER.map(
    (status) =>
      `<option value="${status}"${status === parcel.status ? ' selected' : ''}>${STATUS_META[status].label}</option>`,
  ).join('');
  return `<article class="waybill${enter} rounded-[4px] border border-rule border-l-4 ${meta.left} bg-card px-5 py-4 shadow-[4px_4px_0_0_rgba(205,191,167,0.5)]" data-parcel-id="${esc(parcel.id)}" style="animation-delay:${Math.min(index, 8) * 45}ms">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="flex min-w-0 items-center gap-3">
        <span class="shrink-0 font-mono text-sm font-semibold tracking-wide">${esc(parcel.id)}</span>
        <span class="barcode text-ink-soft/80" aria-hidden="true">${barcodeMarkup(parcel.id)}</span>
      </div>
      <span class="stamp ${meta.text} -rotate-2${pop}">${esc(meta.label)}</span>
    </div>
    <div class="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div class="min-w-0">
        <p class="flex flex-wrap items-baseline gap-x-2 font-display text-[1.65rem] font-semibold leading-tight">
          <span class="break-words">${esc(parcel.sender)}</span>
          <span class="text-ink-soft/60" aria-hidden="true">→</span>
          <span class="sr-only">to</span>
          <span class="break-words">${esc(parcel.destination)}</span>
        </p>
        <p class="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-soft">
          ${esc(formatWeight(parcel.weight_kg))} <span aria-hidden="true">·</span> ${esc(formatINR(parcel.price_inr))}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <label class="sr-only" for="status-select-${index}">Update status for ${esc(parcel.id)}</label>
        <select id="status-select-${index}" data-status-id="${esc(parcel.id)}" class="status-select"${state.pendingId === parcel.id ? ' disabled' : ''}>${options}</select>
      </div>
    </div>
  </article>`;
}

function matchesQuery(parcel: Parcel, query: string): boolean {
  if (!query) return true;
  return [parcel.id, parcel.sender, parcel.destination, parcel.status, STATUS_META[parcel.status].label].some((value) =>
    value.toLowerCase().includes(query),
  );
}

function renderManifest(): void {
  if (state.loading) {
    manifestEl.innerHTML = skeletonMarkup();
    return;
  }
  if (state.error) {
    manifestEl.innerHTML = errorMarkup();
    return;
  }
  const visible = [...state.parcels]
    .reverse()
    .filter((p) => (state.filter === 'All' || p.status === state.filter) && matchesQuery(p, state.query));

  if (visible.length === 0) {
    manifestEl.innerHTML = state.parcels.length === 0 ? emptyMarkup() : noMatchesMarkup();
    return;
  }

  const animate = firstListRender;
  firstListRender = false;
  manifestEl.innerHTML = visible.map((parcel, index) => parcelRow(parcel, index, animate)).join('');
}

function renderAll(): void {
  renderStats();
  renderFilters();
  renderManifest();
}

function updateEstimate(): void {
  const raw = weightInput.value.trim();
  const weight = Number(raw);
  const valid = raw !== '' && Number.isFinite(weight) && weight > 0;
  estimateEl.textContent = valid ? formatINR(50 + weight * 35) : '₹—';
}

function setSubmitting(submitting: boolean): void {
  state.submitting = submitting;
  submitBtn.disabled = submitting;
  submitLabel.textContent = submitting ? 'Booking…' : 'Add to manifest';
}

function showFormError(message: string): void {
  formErrorEl.textContent = message;
  formErrorEl.classList.remove('hidden');
}

function hideFormError(): void {
  formErrorEl.textContent = '';
  formErrorEl.classList.add('hidden');
}

async function loadParcels(): Promise<void> {
  state.loading = true;
  state.error = null;
  renderAll();
  try {
    state.parcels = await listParcels();
    state.loading = false;
    setApiStatus('online');
  } catch (error) {
    state.loading = false;
    state.error =
      error instanceof ApiError
        ? error.message
        : 'Could not reach the parcels API. Check that parcels-server is running, then try again.';
    setApiStatus('offline');
  }
  renderAll();
}

function focusStatusSelect(id: string): void {
  const select = manifestEl.querySelector<HTMLSelectElement>(`select[data-status-id="${CSS.escape(id)}"]`);
  select?.focus({ preventScroll: true });
}

async function handleStatusChange(select: HTMLSelectElement): Promise<void> {
  const id = select.dataset.statusId ?? '';
  const next = select.value as Status;
  const parcel = state.parcels.find((p) => p.id === id);
  if (!parcel || parcel.status === next) {
    return;
  }
  const previous = parcel.status;
  select.disabled = true;
  state.pendingId = id;
  try {
    await updateParcelStatus(id, next);
    parcel.status = next;
    const hadFocus = document.activeElement === select;
    state.flashId = id;
    state.pendingId = null;
    renderAll();
    state.flashId = null;
    if (hadFocus) {
      focusStatusSelect(id);
    }
    toast(`${parcel.id} marked ${STATUS_META[next].label.toLowerCase()}.`);
  } catch (error) {
    state.pendingId = null;
    select.disabled = false;
    select.value = previous;
    toast(error instanceof Error ? error.message : "The status change didn't go through. Try again.", 'error');
  }
}

function requireNonBlank(input: HTMLInputElement, fieldName: string): boolean {
  if (input.value.trim() === '') {
    input.setCustomValidity(`Enter ${fieldName}.`);
    input.reportValidity();
    return false;
  }
  input.setCustomValidity('');
  return true;
}

async function handleBook(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  if (state.submitting) {
    return;
  }
  hideFormError();

  const ok = [requireNonBlank(idInput, 'a parcel ID'), requireNonBlank(senderInput, 'a sender'), requireNonBlank(destinationInput, 'a destination')].every(Boolean);
  if (!ok) {
    return;
  }

  const weight = Number(weightInput.value.trim());
  if (!Number.isFinite(weight) || weight <= 0) {
    weightInput.setCustomValidity('Weight must be greater than 0 kg.');
    weightInput.reportValidity();
    return;
  }

  setSubmitting(true);
  try {
    const parcel = await createParcel({
      id: idInput.value.trim(),
      sender: senderInput.value.trim(),
      destination: destinationInput.value.trim(),
      weight_kg: weight,
    });
    state.parcels.push(parcel);
    state.filter = 'All';
    state.query = '';
    searchInput.value = '';
    form.reset();
    updateEstimate();
    state.flashId = parcel.id;
    renderAll();
    state.flashId = null;
    toast(`Waybill ${parcel.id} booked — ${formatINR(parcel.price_inr)}.`);
    idInput.focus();
  } catch (error) {
    showFormError(error instanceof Error ? error.message : "The parcel couldn't be booked. Please try again.");
  } finally {
    setSubmitting(false);
  }
}

function init(): void {
  todayEl.textContent = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  for (const input of [idInput, senderInput, destinationInput]) {
    input.addEventListener('input', () => input.setCustomValidity(''));
  }
  weightInput.addEventListener('input', () => {
    weightInput.setCustomValidity('');
    updateEstimate();
  });

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value.trim().toLowerCase();
    renderManifest();
  });

  filtersEl.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-filter]');
    if (!button) {
      return;
    }
    state.filter = (button.dataset.filter ?? 'All') as Filter;
    renderFilters();
    renderManifest();
  });

  manifestEl.addEventListener('click', (event) => {
    const actionEl = (event.target as Element).closest<HTMLElement>('[data-action]');
    if (!actionEl) {
      return;
    }
    if (actionEl.dataset.action === 'retry') {
      void loadParcels();
    } else if (actionEl.dataset.action === 'clear') {
      state.query = '';
      state.filter = 'All';
      searchInput.value = '';
      renderFilters();
      renderManifest();
    }
  });

  manifestEl.addEventListener('change', (event) => {
    const select = (event.target as Element).closest<HTMLSelectElement>('select[data-status-id]');
    if (select) {
      void handleStatusChange(select);
    }
  });

  form.addEventListener('submit', (event) => {
    void handleBook(event);
  });

  updateEstimate();
  void loadParcels();
}

init();
