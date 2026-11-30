interface RightBarProps {
  overlays?: React.ReactNode;
  title?: string;
  subTitle?: string;
  children?: React.ReactNode;
}

function RightBar({
  overlays,
  title = "Título por defecto",
  subTitle = "Subtítulo por defecto",
  children,
}: RightBarProps) {
  return (
    <div className="animate-slide-in-right w-full bg-background text-primary  h-full border-s border-s-border flex flex-col p-1">
      <div className="p-5 bg-card rounded-xl ">
        <h3>{title}</h3>
        <h5>{subTitle}</h5>
      </div>
      <div>
        {overlays}
        <div className="p-3">{children}</div>
      </div>
    </div>
  );
}

export default RightBar;
