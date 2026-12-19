import React, { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ClipboardList } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";
import { ASSESSMENT_SECTIONS } from "./sections";
import "./Assessments.css";

export default function AssessmentsNav() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const inModule = useLocation().pathname.startsWith("/assessments");
  const [open, setOpen] = useState(inModule);

  const toggle = () => {
    if (!inModule) {
      setOpen(true);
      navigate("/assessments");
    } else {
      setOpen((o) => !o);
    }
  };

  return (
    <>
      <button type="button" className={`cz-nav-item ${inModule && !open ? "active" : ""}`} aria-expanded={open} aria-controls="cz-as-menu" onClick={toggle}>
        <ClipboardList size={18} aria-hidden="true" /> {t("assess.nav")}
        <ChevronDown size={16} aria-hidden="true" className={`cz-as-chevron ${open ? "open" : ""}`} />
      </button>
      <div id="cz-as-menu" className="cz-as-menu" role="group" aria-label={t("assess.menuLabel")} hidden={!open}>
        {ASSESSMENT_SECTIONS.map((s) => (
          <NavLink key={s.id} to={s.path} end className="cz-nav-item cz-as-sub">
            {t(`assess.${s.id}`)}
          </NavLink>
        ))}
      </div>
    </>
  );
}
