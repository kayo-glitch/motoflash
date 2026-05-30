
import { Ride, UserProfile, RideStatus, UserRole } from '../types';

const RIDES_KEY = 'motoflash_rides';
const USER_KEY = 'motoflash_user';

export const mockService = {
  // Auth Mock
  getUser: (): UserProfile | null => {
    const data = localStorage.getItem(USER_KEY);
    return data ? JSON.parse(data) : null;
  },
  
  setUser: (user: UserProfile) => {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    window.dispatchEvent(new Event('storage'));
  },

  logout: () => {
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event('storage'));
  },

  // Rides Mock
  getRides: (): Ride[] => {
    const data = localStorage.getItem(RIDES_KEY);
    return data ? JSON.parse(data) : [];
  },

  addRide: (ride: Omit<Ride, 'id'>) => {
    const rides = mockService.getRides();
    const newRide = { ...ride, id: Math.random().toString(36).substr(2, 9) };
    rides.push(newRide as Ride);
    localStorage.setItem(RIDES_KEY, JSON.stringify(rides));
    window.dispatchEvent(new Event('storage'));
    return newRide;
  },

  updateRide: (rideId: string, updates: Partial<Ride>) => {
    const rides = mockService.getRides();
    const index = rides.findIndex(r => r.id === rideId);
    if (index !== -1) {
      rides[index] = { ...rides[index], ...updates, updatedAt: new Date().toISOString() };
      localStorage.setItem(RIDES_KEY, JSON.stringify(rides));
      window.dispatchEvent(new Event('storage'));
    }
  },

  subscribeRides: (callback: (rides: Ride[]) => void) => {
    const handler = () => callback(mockService.getRides());
    window.addEventListener('storage', handler);
    // Initial call
    handler();
    return () => window.removeEventListener('storage', handler);
  }
};
