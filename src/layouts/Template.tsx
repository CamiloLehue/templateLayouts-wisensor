import { Outlet } from "react-router";
import Header from "./header/Header";
import Sidebar from "./sidebar/Sidebar";
import { configServer } from "@/config/ConfigServer";
import { DropdownProvider } from "@/components/ui/Dropdown";
import { useState } from "react";

function Template() {
  const { useCompany, useConfigApp } = configServer();
  const [isOpenSidebar, setOpenSidebar] = useState(false);
  return (
    <DropdownProvider>
      <div className="min-h-screen w-screen flex overflow-hidden bg-linear-to-tr from-background via-foreground-100 to-background">
        <Sidebar
          useCompany={useCompany}
          useConfigApp={useConfigApp}
          isOpenSidebar={isOpenSidebar}
          setIsOpenSidebar={setOpenSidebar}
        />
        <div className="flex-1 w-full flex flex-col z-0   pe-2 pb-2">
          <div className="relative w-full flex items-center p-1 animate-slide-in-top z-60">
            <Header
              useConfigApp={useConfigApp}
              isOpenSidebar={isOpenSidebar}
              setIsOpenSidebar={setOpenSidebar}
            />
            <div className="w-1/2 absolute left-[50%] z-30 top-0 m-0.5 -translate-x-1/2 bg-linear-to-l from-transparent via-contrast/10 to-transparent h-[0.6px] "></div>
          </div>
          <div className="flex-1 flex flex-col z-0  overflow-hidden  ">
            <main className="flex-1 overflow-auto w-full  ">
              <Outlet />
            </main>
          </div>
        </div>
      </div>
    </DropdownProvider>
  );
}

export default Template;
