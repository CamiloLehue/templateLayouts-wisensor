import { cn } from "@/libs/clsx";
import type { ReactNode } from "react";

const STATUS_CONFIG: Record<number, { label: string; className: string }> = {
    1: {
        label: "En operación",
        className: "bg-linear-to-br from-green-500/10 text-green-100",
    },
    2: {
        label: "Retrasado",
        className: "bg-linear-to-br from-red-500/10 text-red-100",
    },
    3: {
        label: "Detenido",
        className: "bg-linear-to-br from-yellow-500/10 text-yellow-100",
    },
    4: {
        label: "Sin datos",
        className: "bg-linear-to-br from-blue-500/10 text-blue-100",
    },
    5: {
        label: "Alertas nuevas",
        className: "bg-linear-to-br from-purple-500/10 text-purple-100",
    },
};

const DEFAULT_STATUS = {
    label: "Desconocido",
    className: "bg-gray-500/40  text-gray-100",
};

const Live = () => {
    const status = (id: number): string =>
        (STATUS_CONFIG[id] ?? DEFAULT_STATUS).label;

    const colorStatus = (id: number): string =>
        (STATUS_CONFIG[id] ?? DEFAULT_STATUS).className;

    return (
        <div className="relative w-full h-full bg-background/80">
            <TopBar>

                <div className="flex items-center">
                    <ul className="flex h-full items-center">
                        {
                            Array.from({ length: 6 }).map((_, index) => {
                                return (
                                    <li key={index}>
                                        <div className={cn(`px-4 py-3.5 flex items-center gap-1 
                                            ${colorStatus(index + 1)}
                                            `)}>
                                            <p>{
                                                status(index + 1)
                                            }</p>
                                            <span className="text-xs font-bold text-primary">
                                                {index}
                                            </span>
                                        </div>
                                    </li>
                                );
                            })
                        }
                    </ul>
                </div>
            </TopBar>

            <div className="relative w-full ">
                <div className="grid grid-cols-12 gap-1">
                    <div className="relative col-span-8 min-h-230 bg-linear-to-bl from-background to-foreground border border-accent/50 rounded-2xl rounded-tl-none">
                        <div className="absolute -left-50 h-200 w-200 rounded-full bg-card blur-3xl opacity-5 "></div>

                    </div>
                    <div className="col-span-4 min-h-230 bg-background"></div>

                </div>
            </div>
        </div>
    );
}


interface TopBarProps {
    title?: string;
    topTitle?: string;
    children?: ReactNode;
}

const TopBar = ({
    title = "Radares y sitios",
    topTitle = "Centro de monitoreo en vivo",
    children,
}: TopBarProps) => {
    return (
        <div className="relative flex items-center justify-start w-full bg-linear-to-br from-foreground to-background border-t border-t-accent min-h-13">
            <div className="flex flex-col shrink-0 px-5 py-1">
                <h2 className="text-brand-200 font-normal text-sm text-left tracking-[0.21rem] text-nowrap">{topTitle}</h2>
                <h1 className="text-primary leading-4 font-medium text-xl text-left tracking-[0.2rem] text-nowrap">
                    {title}
                </h1>
            </div>
            <div className="flex-1 self-stretch relative flex items-center">
                {children}
            </div>
        </div>
    );
}

export default Live;