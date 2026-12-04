import { useQuery } from '@tanstack/react-query'
import { getOdometerCapability } from '@/features/odometer/api'

/**
 * Is the odometer ledger on? Hidden (false) while loading and whenever the request fails
 * (404, 403, network): ledger screens and controls only show on an explicit true.
 */
export function useOdometerLedger(): { enabled: boolean; isLoading: boolean } {
  const query = useQuery({
    queryKey: ['odometer-capability'],
    queryFn: ({ signal }) => getOdometerCapability(signal),
    staleTime: 5 * 60_000,
    retry: false,
  })
  return { enabled: query.data === true, isLoading: query.isPending }
}
