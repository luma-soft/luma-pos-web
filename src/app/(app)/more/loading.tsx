import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { MobileListSection, MobileTopBar } from "@/components/mobile-ui";
import AppLoading from "../loading";

const fill = "bg-black/[0.08] dark:bg-white/[0.08]";

/** A MobileListRow placeholder: icon, 17pt title line, inset separator. */
function RowSkeleton({ width }: { width: number }) {
  return (
    <div className="group flex min-h-[52px] items-center gap-4 pl-ios-inset" aria-hidden="true">
      <span className={`size-[22px] shrink-0 rounded-md ${fill}`} />
      <span className="flex min-h-[52px] min-w-0 flex-1 items-center border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
        <span className={`h-[14px] rounded ${fill}`} style={{ width }} />
      </span>
    </div>
  );
}

/**
 * More tab loading state. Phones: the large title, search capsule and the
 * grouped sections of MorePage (manager layout), not a list screen's tabs and
 * rows. Desktop keeps the shared page skeleton.
 */
export default function MoreLoading() {
  const t = useTranslations();
  const sections: [string | undefined, number[]][] = [
    [t("nav.groups.partners"), [96, 112]],
    [undefined, [88, 72, 80, 96, 104]],
    [undefined, [80, 88]],
    [t("nav.tools"), [80]],
    [t("nav.groups.system"), [96]],
    [t("mobile.more.account"), [88, 104]],
  ];
  return (
    <>
      <div role="status" aria-label={t("common.loading")} className="min-h-full bg-canvas lg:hidden">
        <MobileTopBar title={t("nav.more")} />
        <div className="space-y-6 px-ios-inset pb-6">
          <div className="flex h-11 items-center gap-2 rounded-full bg-[rgb(118_118_128/0.12)] pl-3.5 pr-1 text-[17px] text-ios-label-secondary dark:bg-[rgb(118_118_128/0.24)]" aria-hidden="true">
            <Search className="size-[19px] shrink-0" strokeWidth={2.4} />
            {t("mobile.more.searchPrompt")}
          </div>
          {sections.map(([title, rows], index) => (
            <MobileListSection key={index} title={title}>
              {rows.map((width, row) => <RowSkeleton key={row} width={width} />)}
            </MobileListSection>
          ))}
        </div>
      </div>
      <div className="max-lg:hidden"><AppLoading /></div>
    </>
  );
}
