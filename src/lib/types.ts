import type { CustomerType, MovementType, OrderChannel, OrderStatus, Role } from "@water-os/validation";

export interface Page<T> { items: T[]; page: number; pageSize: number; total: number }
export interface Me { user: { id: string; name: string; email: string; role: Role }; tenant: { id: string; name: string; nameAr: string | null; currency: string } }
export interface CustomerRow { id: string; code: string; name: string; nameAr: string | null; type: CustomerType; phone: string; area: string | null; depot: string | null; depotAr: string | null; bottlesHeld: number }
export interface Product { id: string; sku: string; name: string; nameAr: string | null; sizeLitres: string; isReturnable: boolean; unitPrice: string; depositAmount: string; active: boolean; imageVersion: number | null }
export interface OrderRow { id: string; orderNumber: string; status: OrderStatus; channel: OrderChannel; deliveryDate: string; slot: string | null; totalAmount: string; customerId: string; customer: string; customerAr: string | null; quantity: number }
export interface Movement { id: string; type: MovementType; quantity: number; depositAmount: string; note: string | null; occurredAt: string; product?: string; productAr?: string | null; customer?: string; customerAr?: string | null; customerId?: string; productId?: string }
export interface OrderDetail {
  id: string; orderNumber: string; status: OrderStatus; channel: OrderChannel; deliveryDate: string; slot: string | null; notes: string | null; totalAmount: string; statusReason: string | null; deliveryOtp?: string;
  proofs: { id: string; outcome: "delivered" | "failed"; failureReason: string | null; note: string | null; otpVerified: boolean; customerCodeScanned: boolean; recipientName: string | null; latitude: string | null; longitude: string | null; createdAt: string }[];
  customer: { id: string; name: string; nameAr: string | null; address: string; phone: string };
  items: { id: string; productId: string; sku: string; product: string; productAr: string | null; isReturnable: boolean; quantity: number; unitPrice: string; lineTotal: string }[];
  movements: Movement[];
  photos: { id: string; contentType: string; sizeBytes: number; takenAt: string | null; createdAt: string }[];
}
export interface CustomerDetail {
  id: string; code: string; name: string; nameAr: string | null; type: CustomerType; phone: string; email: string | null; address: string; area: string | null;
  latitude: number | null; longitude: number | null;
  plans: { id: string; product: string; productAr: string | null; quantity: number; everyWeeks: number; weekday: number; slot: string | null; nextDate: string; active: boolean }[];
  balances: { productId: string; sku: string; product: string; productAr: string | null; held: number; deposit: string }[];
  recentOrders: { id: string; orderNumber: string; status: OrderStatus; deliveryDate: string; totalAmount: string }[];
  recentMovements: Movement[];
}
