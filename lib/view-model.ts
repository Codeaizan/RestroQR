import type { MenuItem, Service, Visit } from "./service";

export const available = (item: MenuItem) => !item.archived && item.available && (item.stock === null || item.stock > 0);
export const ordersAt = (service: Service, visitId: string) => service.orders.filter((order) => order.visitId === visitId);
export const paymentsAt = (service: Service, visitId: string) => service.payments.filter((payment) => payment.visitId === visitId);
export const activeVisit = (service: Service, table: string) => service.visits.find((visit) => ["Open", "Locked"].includes(visit.phase) && visit.tables.includes(table));
export const visitLabel = (service: Service, visit: Visit) => visit.tables.length > 1 ? "Tables " + visit.tables.join(" + ") : service.tables.find((table) => table.id === visit.tables[0])?.label ?? "Table " + visit.tables[0];
export const rawTotal = (service: Service, visitId: string) => ordersAt(service, visitId).flatMap((order) => order.lines).filter((line) => line.status !== "Voided").reduce((amount, line) => amount + line.quantity * line.unitPrice, 0);
export const totalAt = (service: Service, visit: Visit) => visit.total ?? Math.max(0, rawTotal(service, visit.id) - visit.discount);
export const paidAt = (service: Service, visitId: string) => paymentsAt(service, visitId).some((payment) => payment.status === "Applied");
