export type RideStatus = 'pending' | 'accepted' | 'completed' | 'cancelled';
export type UserRole = 'passenger' | 'driver';

export interface Ride {
  id: string;
  passengerId: string;
  passengerName: string;
  destination: string;
  price?: number;
  status: RideStatus;
  driverId?: string;
  driverInfo?: {
    name: string;
    photoURL?: string;
    vehicle: {
      model: string;
      color: string;
      plate: string;
    };
    rating: number;
    pixKey?: string;
  };
  createdAt: string; 
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  role: UserRole;
  displayName: string;
  email?: string;
  phone?: string;
  city?: string;
  rating?: number;
  photoURL?: string;
  pixKey?: string;
  vehicle?: {
    model: string;
    color: string;
    plate: string;
  };
  cpf?: string;
  savedAddresses?: {
    home?: string;
    work?: string;
  };
}

export interface Destination {
  id: string;
  name: string;
  price: number;
}
