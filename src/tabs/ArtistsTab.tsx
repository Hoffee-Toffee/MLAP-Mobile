import React from 'react';
import GroupedTab from './GroupedTab';
import { ScannedTrack } from '../utils/musicScanner';

const ArtistsTab: React.FC<{ tracks: ScannedTrack[] }> = ({ tracks }) => <GroupedTab tracks={tracks} kind="artist" />;

export default ArtistsTab;
