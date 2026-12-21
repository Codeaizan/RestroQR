import { RestaurantApp } from "@/ui/restaurant-app";

export default async function RestaurantPage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  return <RestaurantApp path={path} />;
}
