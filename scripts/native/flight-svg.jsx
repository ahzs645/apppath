import Svg from 'react-native-svg';
import { useWindowDimensions } from 'react-native';
export { Circle, Path, Text, G, Rect, Defs, RadialGradient, Stop } from 'react-native-svg';
// OpenPeach parses 100% as 100 points. Use the FlightGlobe container size.
export default function FlightSvg(props) {
  const { width, height } = useWindowDimensions();
  return <Svg {...props} width={width} height={Math.min(width, height * 0.44)} />;
}
