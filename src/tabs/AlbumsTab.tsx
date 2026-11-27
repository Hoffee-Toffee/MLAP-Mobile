import React from 'react';
import GroupedTab from './GroupedTab';
import { ScannedTrack } from '../utils/musicScanner';

const AlbumsTab: React.FC<{ tracks: ScannedTrack[] }> = ({ tracks }) => <GroupedTab tracks={tracks} kind="album" />;

export default AlbumsTab;
