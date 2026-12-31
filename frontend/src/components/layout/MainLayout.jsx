import { useHubLocale } from "../../i18n/HubLocaleContext";
export default function MainLayout({
  sidebar,
  header,
  children
}) {
  const { t } = useHubLocale();
  // Below 1024px the sidebar becomes a bar on top and the page scrolls as one,
  // with the session timer pinned. From 1024px up only the content scrolls.
  return (
    <div className="min-h-full bg-white lg:flex lg:h-full font-[Outfit,Inter,system-ui,sans-serif] text-[14px] text-[#1c2338]">

      {/* SIDEBAR */}
      <aside className="bg-[#1b2036] text-[#c9cee0] select-none lg:flex lg:w-[260px] lg:shrink-0 lg:flex-col">

        <div className="hidden items-center justify-between px-[18px] pt-5 pb-[18px] lg:flex">
          <span className="text-[22px] font-semibold tracking-[2px] text-white">
            &lt;BACK-END&gt;
          </span>
        </div>

        <div className="mx-[18px] mb-[22px] hidden items-center gap-2.5 rounded-xl border border-[#333b5a] bg-[#252b45] p-3 lg:flex">
          <span className="grid h-[34px] w-[34px] place-items-center rounded-[9px] bg-gradient-to-br from-[#6d6fe0] to-[#8a5fc9] font-semibold text-white">
            S
          </span>
          <div>
            <small className="block text-[10px] tracking-[.5px] text-[#8a93a8]">{t("YOUR COMPANY")}</small>
            <span className="font-semibold text-white">Simulador-dos</span>
          </div>
        </div>

        <div className="lg:flex-1 lg:overflow-y-auto">
          {sidebar}
        </div>
      </aside>

      {/* MAIN */}
      <div className="min-w-0 lg:flex lg:flex-1 lg:flex-col lg:overflow-hidden">

        {/* TOPBAR */}
        <header className="sticky top-0 z-10 flex min-h-[60px] items-center justify-between border-b border-[#e8eaf2] bg-[#fbfbff] px-3 py-2 select-none sm:px-5 lg:static lg:h-[70px] lg:shrink-0 lg:px-8 lg:py-0">
          {header}
        </header>

        {/* CONTENT */}
        <main className="p-3 sm:p-5 lg:flex-1 lg:overflow-y-auto lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
