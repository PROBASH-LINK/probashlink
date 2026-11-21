'use client';

import {createContext,useContext} from 'react';

/** Standalone tools are visible by default. Management cards pause background reads when closed. */
export const AgencySectionVisibility=createContext(true);
export const useManagementSectionVisible=()=>useContext(AgencySectionVisibility);
