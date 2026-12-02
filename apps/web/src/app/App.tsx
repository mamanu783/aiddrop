import { BrowserRouter, Route, Routes } from "react-router-dom";

import { DonorDashboard } from "../features/donors/DonorDashboard.js";
import { HelpChat } from "../features/help/HelpChat.js";
import { NgoConsole } from "../features/ngo/NgoConsole.js";
import { RegisterHousehold } from "../features/officer/RegisterHousehold.js";
import { Layout } from "./Layout.js";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DonorDashboard />} />
          <Route path="help" element={<HelpChat />} />
          <Route path="officer" element={<RegisterHousehold />} />
          <Route path="ngo" element={<NgoConsole />} />
                    <Route path="*" element={<DonorDashboard />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
