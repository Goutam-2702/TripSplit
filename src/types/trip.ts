import type { TripFinancialSummary } from "@/lib/finance/engine";

export type TravelMode =
  | "CAR_CAB"
  | "BUS"
  | "TRAIN"
  | "FLIGHT"
  | "BIKE"
  | "WALKING";

export type ExpenseCategory =
  | "STAY"
  | "FOOD"
  | "TRANSPORT"
  | "ACTIVITIES"
  | "SHOPPING"
  | "OTHER";

export interface TripUserDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface TripMemberDTO {
  id: string;
  tripId: string;
  userId: string;
  role: "ADMIN" | "MEMBER";
  status: "ACTIVE" | "LEFT" | "REMOVED";
  joinedAt: string;
  leftAt: string | null;
  user: TripUserDTO;
}

export interface TripStopDTO {
  id: string;
  tripId: string;
  orderIndex: number;
  locationName: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  plannedArrival: string | null;
  plannedDeparture: string | null;
  durationMinutes: number | null;
  notes: string | null;
  suggestedPlaces: string | null;
  suggestedFood: string | null;
}

export interface RouteSegmentDTO {
  id: string;
  tripId: string;
  fromStopId: string;
  toStopId: string;
  travelMode: TravelMode;
  estimatedMinutes: number | null;
  distanceKm: number | null;
  notes: string | null;
}

export interface ExpenseParticipantDTO {
  id: string;
  expenseId: string;
  memberId: string;
  shareMinor: number;
  explicitInclude: boolean;
  member: {
    id: string;
    user: { id: string; name: string; avatarColor: string };
  };
}

export interface ExpenseDTO {
  id: string;
  tripId: string;
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseDate: string;
  paidByMemberId: string;
  splitType: "EQUAL" | "EXACT";
  isFixedPrepaid: boolean;
  description: string | null;
  receiptUrl: string | null;
  version: number;
  createdById: string;
  paidBy: {
    id: string;
    user: { id: string; name: string; avatarColor: string };
  };
  participants: ExpenseParticipantDTO[];
}

export interface SettlementDTO {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  status: "PENDING" | "PAID";
  paidAt: string | null;
  note: string | null;
  fromMember: {
    id: string;
    user: { id: string; name: string; avatarColor: string };
  };
  toMember: {
    id: string;
    user: { id: string; name: string; avatarColor: string };
  };
  markedBy: { id: string; name: string } | null;
}

export interface ActivityLogDTO {
  id: string;
  tripId: string;
  action: string;
  summary: string;
  createdAt: string;
  actor: { id: string; name: string; avatarColor: string } | null;
}

export interface HydratedTripDTO {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  description: string | null;
  coverImage: string | null;
  budgetMinor: number | null;
  status: "ACTIVE" | "CLOSED";
  closedAt: string | null;
  inviteCode: string;
  version: number;
  createdById: string;
  members: TripMemberDTO[];
  stops: TripStopDTO[];
  segments: RouteSegmentDTO[];
  expenses: ExpenseDTO[];
  settlements: SettlementDTO[];
  activityLogs: ActivityLogDTO[];
  financials: TripFinancialSummary;
}
