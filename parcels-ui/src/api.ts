import type { CreateParcelInput, Parcel, Status } from './types';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function listParcels(): Promise<Parcel[]> {
  const res = await fetch('/parcels', { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new ApiError(res.status, 'The parcels API refused the request. Try again in a moment.');
  }
  const data: unknown = await res.json();
  if (!Array.isArray(data)) {
    throw new ApiError(res.status, 'The parcels API sent an unexpected response.');
  }
  return data as Parcel[];
}

export async function createParcel(input: CreateParcelInput): Promise<Parcel> {
  const res = await fetch('/parcels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new ApiError(
      res.status,
      res.status === 400
        ? "That parcel couldn't be booked — check the weight and try again."
        : "The server couldn't save the parcel. Please try again.",
    );
  }
  return (await res.json()) as Parcel;
}

export async function updateParcelStatus(id: string, status: Status): Promise<void> {
  const res = await fetch(`/parcels/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    throw new ApiError(
      res.status,
      res.status === 404
        ? 'That parcel is no longer in the ledger.'
        : "The status change didn't go through. Try again.",
    );
  }
}
