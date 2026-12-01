export interface TrackInputTypes {
    id: number,
    name: string,
    deviceId: string | number,
    location: string,
    deviceDetail: DeviceDetailTrack,
    
}


export interface DeviceDetailTrack {
    id: number,
    snr: number,
    ber: number,
    rcs: number,
    latitude: number,
    longitude: number,
    trackId: string | number,
}


export interface TracksAnalyzerOutput {
    id: number,
    message: string,
    createdAt: string,
    type: string,
    dBm: number,
    deviceDetail: {
        id: number,
        ber: number,
        name: string,
        rcs: number,
        latitude: number,
        longitude: number,
        trackId: string | number,
        snr: number,
        clasification: {
            id: number,
            name: string,
            confidence: number,
            color: string,
        },
    },
}