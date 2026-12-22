"use client";

import { usePathname } from "next/navigation";
import type { Profile } from "@/db/schema";
import { BackButton } from "./back-button";
import { Brand } from "./brand";
import { ProfileMenu } from "./profile-menu";

type HeaderMeta = {
  title?: string;
  back?: string;
  noBack?: boolean;
};

function resolveMeta(pathname: string): HeaderMeta {
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === "/" || path === "/dashboard") return { title: "Home", noBack: true };

  if (/^\/transactions\/.+\/edit$/.test(path)) return { title: "Edit transaction", back: "/transactions" };
  if (path === "/transactions") return { title: "Transactions", back: "/dashboard" };

  if (path === "/accounts/new") return { title: "Add account", back: "/accounts" };
  if (/^\/accounts\/.+\/edit$/.test(path)) return { title: "Edit account", back: "/accounts" };
  if (/^\/accounts\/.+$/.test(path)) return { title: "Account details", back: "/accounts" };
  if (path === "/accounts") return { title: "Accounts", back: "/dashboard" };

  if (path === "/budgets/new") return { title: "Create budget", back: "/budgets" };
  if (/^\/budgets\/.+\/edit$/.test(path)) return { title: "Edit budget", back: "/budgets" };
  if (path === "/budgets") return { title: "Budgets", back: "/dashboard" };

  const payplanItemsMatch = /^\/payplan\/([^/]+)\/items\/[^/]+$/.exec(path);
  if (payplanItemsMatch) {
    return {
      title: "Category transactions",
      back: `/payplan/${payplanItemsMatch[1]}`,
    };
  }
  if (/^\/payplan\/[^/]+$/.test(path)) return { title: "PayPlan details", back: "/payplan" };
  if (path === "/payplan") return { title: "PayPlan", back: "/dashboard" };

  if (path === "/categories") return { title: "Categories", back: "/dashboard" };

  if (path === "/split-bills/new") return { title: "Create split bill", back: "/split-bills" };
  if (/^\/split-bills\/.+\/edit$/.test(path)) return { title: "Edit split bill", back: "/split-bills" };
  if (/^\/split-bills\/.+$/.test(path)) return { title: "Split bill details", back: "/split-bills" };
  if (path === "/split-bills") return { title: "Split Bill", back: "/dashboard" };

  if (/^\/reports\/categories\/.+$/.test(path)) return { title: "Category details", back: "/reports" };
  if (path === "/reports") return { title: "Reports", back: "/dashboard" };

  if (path === "/transfers") return { title: "Transfer", back: "/accounts" };
  return {};
}

export function HeaderContent({
  profile,
  email,
}: {
  profile: Profile;
  email: string;
}) {
  const pathname = usePathname();
  const meta = resolveMeta(pathname);
  const showBack = !meta.noBack && meta.back !== undefined;

  return (
    <>
      {showBack ? (
        <>
          <BackButton fallback={meta.back} title={meta.title} />
          <div className="flex-1" />
          <ProfileMenu profile={profile} email={email} />
        </>
      ) : (
        <>
          <Brand showLabel={false} />
          <div className="flex-1" />
          <ProfileMenu profile={profile} email={email} />
        </>
      )}
    </>
  );
}
