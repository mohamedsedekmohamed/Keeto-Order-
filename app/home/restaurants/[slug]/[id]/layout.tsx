import Footer from "@/components/Footer";
import MetaPixel from "@/components/MetaPixel";
import RestaurantProvider from "@/context/RestaurantContext";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // الـ Provider الآن سيعتمد على نفسه لجلب الـ id من الرابط
    <RestaurantProvider>
      <MetaPixel />
      <div className="flex flex-col min-h-screen">
       
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    </RestaurantProvider>
  );
}