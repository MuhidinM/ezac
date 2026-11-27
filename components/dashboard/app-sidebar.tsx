"use client";

import type * as React from "react";
import Link from "next/link";
import { Globe, LifeBuoy } from "lucide-react";

import { NavMain } from "@/components/dashboard/nav-main";
import { NavSecondary } from "@/components/dashboard/nav-secondary";
import { NavUser } from "@/components/dashboard/nav-user";
import { PortalLanguageSync } from "@/components/dashboard/portal-language";
import { NAV_SECTIONS, canSee } from "@/components/dashboard/nav-config";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarGroup,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { fetchSession, useSession } from "@/lib/auth/use-session";
import { usePortalT } from "@/lib/i18n/portal-client";

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const { session, isLoading, unavailable } = useSession();
  const { t, dir } = usePortalT();
  const isBranch = session?.isBranch ?? false;

  const secondaryItems = [
    { title: t.chrome.helpFaq, url: "/faq", icon: LifeBuoy },
    { title: t.chrome.publicWebsite, url: "/", icon: Globe },
  ];

  return (
    // The sidebar sits on the start side: the right in right-to-left languages.
    <Sidebar variant="inset" side={dir === "rtl" ? "right" : "left"} {...props}>
      <PortalLanguageSync />
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="hover:bg-transparent">
              <Link href={isBranch ? "/dashboard/branch" : "/dashboard"}>
                <div className="flex aspect-square size-9 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/5">
                  {/* eslint-disable-next-line @next/next/no-img-element -- brand mark served as a static asset */}
                  <img src="/logo.svg" alt="" className="size-6 object-contain" />
                </div>
                <div className="grid flex-1 text-start leading-tight">
                  <span className="truncate text-sm font-semibold tracking-tight text-navy">
                    EZAC
                  </span>
                  <span className="truncate text-xs text-sidebar-foreground/70">
                    {isBranch ? t.chrome.branchPortal : t.chrome.operationsConsole}
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {isLoading ? (
          // The menu depends on the roles; showing a guess first makes items flash in and out.
          <SidebarGroup>
            <SidebarMenu className="gap-0.5">
              {Array.from({ length: 6 }, (_, index) => (
                <SidebarMenuItem key={index}>
                  <SidebarMenuSkeleton showIcon />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ) : !session && unavailable ? (
          // Offline or the sign-in service is down: not the same as having no access.
          <div className="space-y-2 px-4 py-3 text-sm text-sidebar-foreground/70" role="status">
            <p>{t.chrome.accountUnavailable}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void fetchSession({ force: true })}>
              {t.chrome.tryAgain}
            </Button>
          </div>
        ) : !session ? (
          // Signed in, but the account has no portal role.
          <p className="px-4 py-3 text-sm text-sidebar-foreground/70">{t.chrome.noAccess}</p>
        ) : (
          NAV_SECTIONS.map((section) => (
            <NavMain
              key={section.key}
              label={t.nav.sections[section.key]}
              items={section.items
                .filter((item) => canSee(item.audience, session))
                .map((item) => ({ ...item, title: t.nav.items[item.key] }))}
            />
          ))
        )}
        <NavSecondary items={secondaryItems} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
