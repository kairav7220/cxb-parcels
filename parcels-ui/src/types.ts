export type Status = 'Received' | 'InTransit' | 'Delivered';

export interface Parcel {
  id: string;
  sender: string;
  destination: string;
  weight_kg: number;
  price_inr: number;
  status: Status;
}

export interface CreateParcelInput {
  id: string;
  sender: string;
  destination: string;
  weight_kg: number;
}
