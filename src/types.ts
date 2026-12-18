export type Role = 'driver' | 'manager';

export type Company = {
  code: string;
  name: string;
  createdAt: string;
};

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyCode: string;
  companyName: string;
  passwordHash: string;
  salt: string;
  verified: boolean;
  createdAt: string;
};

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyCode: string;
  companyName: string;
  createdAt: string;
};

export type VehicleStatus = 'idle' | 'active' | 'maintenance';

export type Vehicle = {
  id: string;
  plate: string;
  brand: string;
  model: string;
  type: string;
  driverId?: string;
  driverName?: string;
  coldChain: boolean;
  odometerKm: number;
  status: VehicleStatus;
  maintenanceDue: string;
  inspectionDue: string;
  insuranceDue: string;
  fuelConsumption: number;
  createdAt: string;
};

export type TripEvent = {
  type: 'hard_brake' | 'hard_acceleration' | 'speeding' | 'break' | 'temperature' | 'collision';
  timestamp: number;
  value?: number;
  label: string;
};

export type TripAssignment = {
  id: string;
  companyCode: string;
  driverId: string;
  driverName: string;
  vehicleId: string;
  plate: string;
  vehicleLabel: string;
  routeFrom: string;
  routeTo: string;
  plannedAt: string;
  note?: string;
  status: 'assigned' | 'completed';
  createdAt: string;
};

export type TripRecord = {
  id: string;
  driverId: string;
  driverName: string;
  companyCode: string;
  vehicleId: string;
  plate: string;
  vehicleLabel: string;
  tripType: 'solo' | 'shared';
  coDriver?: string;
  routeFrom: string;
  routeTo: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  distanceKm: number;
  maxSpeedKmh: number;
  averageSpeedKmh: number;
  preTripPhoto?: string;
  postTripPhoto?: string;
  trailerLocked: boolean;
  trailerSealed: boolean;
  sealNo?: string;
  coldChain: boolean;
  minTemp?: number;
  maxTemp?: number;
  fuelLiters: number;
  fuelCost: number;
  carbonKg: number;
  drivingScore: number;
  deliveryStatus: 'delivered' | 'damaged' | 'missing' | 'partial';
  deliveryNote?: string;
  events: TripEvent[];
  signature: string;
  createdAt: string;
};

export type NotificationKind =
  | 'utts'
  | 'fuel'
  | 'maintenance'
  | 'violation'
  | 'status'
  | 'break'
  | 'coldchain'
  | 'system'
  | 'announcement';

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  readBy?: Record<string, boolean>;
  outgoing?: boolean;
  severity?: 'info' | 'warning' | 'danger' | 'success';
};

export type LiveDriver = {
  id: string;
  name: string;
  plate: string;
  vehicleLabel: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  status: 'driving' | 'break' | 'idle' | 'speeding';
  route: string;
  updatedAt: number;
  coldChain: boolean;
  temperature?: number;
  score: number;
};

export type MapMarker = {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
  sublabel?: string;
  speedKmh?: number;
  selected?: boolean;
  tone?: 'turquoise' | 'warning' | 'danger' | 'ice';
};

export type FuelStation = {
  id: string;
  name: string;
  distanceKm: number;
  dieselPrice: number;
  brand: string;
};

export type HealthState = {
  bpm: number;
  fatigue: number;
  minutesToBreak: number;
  onBreak: boolean;
  breaks: number;
  bpmSeries: number[];
};


export type MaintenanceStatus = 'reported' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export type MaintenanceCategory = 'engine' | 'brakes' | 'tires' | 'electrical' | 'cooling' | 'inspection' | 'other';

export type MaintenanceRecord = {
  id: string;
  companyCode: string;
  vehicleId: string;
  vehiclePlate: string;
  category: MaintenanceCategory;
  title: string;
  notes?: string;
  status: MaintenanceStatus;
  dueDate?: string;
  dueOdometerKm?: number;
  reportedBy: string;
  reportedByName: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  completionNotes?: string;
};


export type FuelEntry = {
  id: string;
  companyCode: string;
  vehicleId: string;
  vehiclePlate: string;
  litres: number;
  unitPrice: number;
  totalCost: number;
  odometerKm: number;
  filledAt: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
};


export type CompanyDocumentCategory = 'vehicle' | 'driver' | 'trip' | 'delivery' | 'company';

export type CompanyDocument = {
  id: string;
  companyCode: string;
  category: CompanyDocumentCategory;
  title: string;
  fileName: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  sharedWithDrivers: boolean;
  uploadedBy: string;
  createdAt: string;
  status: 'pending' | 'available';
};
