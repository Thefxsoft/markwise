import { SignOut } from "@/components/sign-out";
import { requireRole } from "@/lib/auth";

export default async function ParentLayout({ children }: LayoutProps<"/parent">) {
  await requireRole("parent");
  return (
    <>
      {children}
      <div className="mx-auto w-full max-w-md px-5 pb-8">
        <SignOut />
      </div>
    </>
  );
}
