import * as Linking from "expo-linking";
import { API_URL } from "./config";

// The terms and privacy notices live on the Tutaira website.
export const openTerms = () => Linking.openURL(`${API_URL}/terms`);
export const openPrivacy = () => Linking.openURL(`${API_URL}/privacy`);
export const openChildPrivacy = () => Linking.openURL(`${API_URL}/privacy/children`);
