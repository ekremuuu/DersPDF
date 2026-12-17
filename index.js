import { registerRootComponent } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { preloadSplashLogo } from './mobile/splash-brand';
import { installDiagnostics } from './mobile/diagnostics';

installDiagnostics();
SplashScreen.preventAutoHideAsync().catch(()=>{});
preloadSplashLogo();
registerRootComponent(require('./mobile/App').default);
