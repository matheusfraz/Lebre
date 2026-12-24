import { Platform } from 'react-native';

/**
 * Whether this app may show card and Pix. Never in a published iPhone app (App Store rules on payments outside
 * Apple). While developing (`__DEV__`, the app served by `expo start`) the iPhone shows them too, to be tested.
 */
export const paymentsOffered = Platform.OS !== 'ios' || __DEV__;
