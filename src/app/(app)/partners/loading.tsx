import AppLoading from "../loading";
import { PartnersMobileLoading } from "./partners-mobile-loading";

/** Phones: the outline of the customer / supplier list itself. Desktop keeps the shared page skeleton. */
export default function PartnersLoading() {
  return (
    <>
      <PartnersMobileLoading />
      <div className="max-lg:hidden"><AppLoading /></div>
    </>
  );
}
